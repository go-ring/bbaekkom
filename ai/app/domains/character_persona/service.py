import base64
import asyncio
import io
import json
import logging
import re
from dataclasses import dataclass
from typing import Any

import requests
from fastapi import UploadFile
from PIL import Image, UnidentifiedImageError

from app.core.concurrency import CHARACTER_PERSONA_SEMAPHORE
from app.core.config import settings
from app.core.executors import run_external_api
from app.core.exceptions import LLMException, ValidationException
from app.domains.character_persona.prompts import (
    AvailableVoiceType,
    CHARACTER_PERSONA_SYSTEM_PROMPT,
    build_character_persona_user_prompt,
)
from app.domains.character_persona.schemas import (
    CharacterPersonaData,
    CharacterPersonaGenerateRequest,
    CharacterPersonaGenerateResponse,
    CharacterPersonaPersonalityOption,
)
from app.domains.tts.voice_profiles import VOICE_PROFILES

logger = logging.getLogger(__name__)
ALLOWED_IMAGE_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_IMAGE_PIXELS = 4096 * 4096
LLM_IMAGE_MAX_SIDE = 768
LLM_IMAGE_JPEG_QUALITY = 85
MAX_GMS_RESPONSE_BYTES = 2 * 1024 * 1024
GMS_REQUEST_TIMEOUT_SECONDS = 90.0
CHARACTER_PERSONA_MODEL = "gemini-2.5-pro"
GMS_RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}
GMS_MAX_ATTEMPTS = 2
GMS_RETRY_DELAY_SECONDS = 3
JSON_CODE_BLOCK_PATTERN = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL | re.IGNORECASE)
GENERIC_OBJECT_NAMES = {"object", "객체", "사물", "물건"}
OBJECT_NAME_NOISE_WORDS = {
    "귀여운",
    "예쁜",
    "작은",
    "큰",
    "둥근",
    "말랑한",
    "부드러운",
    "포근한",
    "사랑스러운",
    "깜찍한",
    "멋진",
    "하얀",
    "흰",
    "검은",
    "까만",
    "빨간",
    "파란",
    "노란",
    "초록",
    "분홍",
    "분홍색",
    "핑크",
    "핑크색",
    "보라",
    "보라색",
    "갈색",
    "회색",
    "캐릭터",
    "친구",
    "요정",
    "마법",
    "아기",
}
OBJECT_NAME_SUFFIX_NOISE_WORDS = ("친구", "캐릭터", "요정")


@dataclass(frozen=True)
class UploadedCutoutImage:
    content: bytes
    mime_type: str
    file_name: str


async def generate_character_persona(
    request: CharacterPersonaGenerateRequest,
    image: UploadFile,
) -> CharacterPersonaGenerateResponse:
    uploaded_image = await _read_required_cutout_image(image)
    data = await generate_character_persona_data(request, uploaded_image)

    return CharacterPersonaGenerateResponse(
        status=200,
        message="캐릭터 성격 정보 생성 성공",
        data=data,
    )


async def generate_character_persona_from_bytes(
    request: CharacterPersonaGenerateRequest,
    image_bytes: bytes,
    mime_type: str,
    file_name: str = "cutout-image.png",
) -> CharacterPersonaData:
    uploaded_image = _prepare_required_cutout_image(
        content=image_bytes,
        mime_type=mime_type,
        file_name=file_name,
    )
    return await generate_character_persona_data(request, uploaded_image)


async def generate_character_persona_data(
    request: CharacterPersonaGenerateRequest,
    uploaded_image: UploadedCutoutImage,
) -> CharacterPersonaData:
    _validate_request(request)

    available_voice_options = _build_available_voice_options()
    llm_json = await _request_character_persona(
        request=request,
        image=uploaded_image,
        available_voice_types=available_voice_options,
    )
    return _parse_character_persona(llm_json, request, _extract_available_voice_type_names(available_voice_options))


def _build_available_voice_options() -> list[AvailableVoiceType]:
    return [
        {
            "voiceType": profile.voice_type,
            "stylePrompt": profile.style_prompt,
        }
        for profile in sorted(VOICE_PROFILES.values(), key=lambda item: item.voice_type)
    ]


def _extract_available_voice_type_names(
    available_voice_types: list[AvailableVoiceType],
) -> list[str]:
    return [option["voiceType"] for option in available_voice_types]


def _validate_request(request: CharacterPersonaGenerateRequest) -> None:
    object_name = request.object_name.strip() if request.object_name else ""
    if not object_name:
        raise ValidationException(message="objectName is required.")
    if len(object_name) > 50:
        raise ValidationException(message="objectName must be 50 characters or less.")

    if not request.available_personalities:
        raise ValidationException(message="availablePersonalities must not be empty.")

    seen_ids: set[int] = set()
    for option in request.available_personalities:
        if option.personality_id <= 0:
            raise ValidationException(message="personalityId must be positive.")
        if option.personality_id in seen_ids:
            raise ValidationException(message="availablePersonalities contains duplicate personalityId.")
        seen_ids.add(option.personality_id)

        personality_name = option.personality_name.strip() if option.personality_name else ""
        if not personality_name:
            raise ValidationException(message="personalityName is required.")


async def _read_required_cutout_image(file: UploadFile | None) -> UploadedCutoutImage:
    if not file:
        raise ValidationException(
            message="Image file is required to generate character persona.",
            data={"field": "image"},
        )

    try:
        content = await file.read()
    finally:
        await file.close()

    return _prepare_required_cutout_image(
        content=content,
        mime_type=file.content_type or "",
        file_name=file.filename or "cutout-image.png",
    )


def _prepare_required_cutout_image(
    content: bytes,
    mime_type: str,
    file_name: str,
) -> UploadedCutoutImage:
    if mime_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise ValidationException(
            message="Unsupported image content type.",
            data={
                "contentType": mime_type,
                "supportedContentTypes": sorted(ALLOWED_IMAGE_CONTENT_TYPES),
            },
        )

    if not content:
        raise ValidationException(message="Uploaded image file is empty.")
    if len(content) > MAX_IMAGE_BYTES:
        raise ValidationException(
            message="Uploaded image file is too large.",
            data={"maxBytes": MAX_IMAGE_BYTES, "actualBytes": len(content)},
        )

    return _prepare_llm_image(
        content=content,
        mime_type=mime_type,
        file_name=file_name,
    )


async def _request_character_persona(
    request: CharacterPersonaGenerateRequest,
    image: UploadedCutoutImage,
    available_voice_types: list[AvailableVoiceType],
) -> dict[str, Any]:
    if not settings.gms_key:
        raise LLMException(message="GMS API key is not configured.")

    payload = _build_gemini_persona_payload(
        request=request,
        image=image,
        available_voice_types=available_voice_types,
    )

    try:
        logger.info(
            "Character persona GMS request - model: %s, parts: %s, imageContentType: %s, imageBytes: %s",
            CHARACTER_PERSONA_MODEL,
            len(payload["contents"][0]["parts"]),
            image.mime_type,
            len(image.content),
        )
        response_json = await _post_to_gms(payload)
    except LLMException:
        raise
    except Exception as exc:
        logger.exception("Character persona LLM request failed: %s", str(exc))
        raise LLMException(
            message="Failed to generate character persona.",
            data={"detail": str(exc)},
        )

    content = _extract_gemini_text(response_json)
    if not content or not content.strip():
        raise LLMException(
            message="Character persona LLM response is empty.",
            data={"response": response_json},
        )

    return _extract_json(content.strip())


def _build_gemini_persona_payload(
    request: CharacterPersonaGenerateRequest,
    image: UploadedCutoutImage,
    available_voice_types: list[AvailableVoiceType],
) -> dict[str, Any]:
    encoded_image = base64.b64encode(image.content).decode("utf-8")
    text_prompt = "\n\n".join(
        [
            CHARACTER_PERSONA_SYSTEM_PROMPT,
            "Input JSON:",
            build_character_persona_user_prompt(request, available_voice_types),
        ]
    )

    return {
        "contents": [
            {
                "parts": [
                    {"text": text_prompt},
                    {
                        "inline_data": {
                            "mime_type": image.mime_type,
                            "data": encoded_image,
                        }
                    },
                ]
            }
        ],
    }


def _prepare_llm_image(content: bytes, mime_type: str, file_name: str) -> UploadedCutoutImage:
    try:
        image = Image.open(io.BytesIO(content))
        width, height = image.size
        if width * height > MAX_IMAGE_PIXELS:
            raise ValidationException(
                message="Uploaded image pixel count is too large.",
                data={
                    "maxPixels": MAX_IMAGE_PIXELS,
                    "actualPixels": width * height,
                    "width": width,
                    "height": height,
                },
            )
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise ValidationException(
            message="Uploaded image file cannot be decoded.",
            data={"fileName": file_name, "contentType": mime_type},
        ) from exc

    original_width, original_height = image.size
    image.thumbnail((LLM_IMAGE_MAX_SIDE, LLM_IMAGE_MAX_SIDE))

    if image.mode in {"RGBA", "LA"}:
        background = Image.new("RGB", image.size, (255, 255, 255))
        alpha = image.getchannel("A")
        background.paste(image.convert("RGBA"), mask=alpha)
        image = background
    else:
        image = image.convert("RGB")

    output = io.BytesIO()
    image.save(output, format="JPEG", quality=LLM_IMAGE_JPEG_QUALITY, optimize=True)
    prepared_content = output.getvalue()

    logger.info(
        "Character persona image prepared - originalBytes: %s, preparedBytes: %s, "
        "originalSize: %sx%s, preparedSize: %sx%s",
        len(content),
        len(prepared_content),
        original_width,
        original_height,
        image.width,
        image.height,
    )

    return UploadedCutoutImage(
        content=prepared_content,
        mime_type="image/jpeg",
        file_name=f"{file_name.rsplit('.', 1)[0]}.jpg",
    )


async def _post_to_gms(payload: dict[str, Any]) -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8")
    logger.info(
        "Character persona GMS payload - url: %s, bodyBytes: %s, hasContents: %s",
        _build_gemini_persona_url(),
        len(body),
        bool(payload.get("contents")),
    )

    for attempt in range(1, GMS_MAX_ATTEMPTS + 1):
        try:
            queue_wait_started_at = asyncio.get_running_loop().time()
            async with CHARACTER_PERSONA_SEMAPHORE:
                queue_wait_ms = int((asyncio.get_running_loop().time() - queue_wait_started_at) * 1000)
                request_started_at = asyncio.get_running_loop().time()
                logger.info(
                    "Character persona concurrency acquired - queueWaitMs=%s",
                    queue_wait_ms,
                )
                body_text = await run_external_api(_send_gms_request, body)
                logger.info(
                    "Character persona external call completed - elapsedMs=%s",
                    int((asyncio.get_running_loop().time() - request_started_at) * 1000),
                )
            break
        except LLMException as error:
            status_code = (error.data or {}).get("status_code")
            if attempt >= GMS_MAX_ATTEMPTS or status_code not in GMS_RETRYABLE_STATUS_CODES:
                raise

            logger.warning(
                "Retrying character persona GMS request after transient error. attempt=%s/%s status=%s delay=%ss",
                attempt,
                GMS_MAX_ATTEMPTS,
                status_code,
                GMS_RETRY_DELAY_SECONDS,
            )
            await asyncio.sleep(GMS_RETRY_DELAY_SECONDS)

    try:
        return json.loads(body_text)
    except json.JSONDecodeError as exc:
        logger.error(
            "Character persona GMS response JSON parse failed - bytes: %s, preview: %s, "
            "error: %s",
            len(body_text.encode("utf-8")),
            body_text[:200],
            str(exc),
        )
        raise LLMException(
            message="Character persona LLM response body is not valid JSON.",
            data={
                "body_preview": body_text[:1000],
                "detail": str(exc),
            },
        ) from exc


def _send_gms_request(
    body: bytes,
) -> str:
    try:
        logger.info(
            "Character persona GMS requests HTTP request - url: %s, bodyBytes: %s, "
            "timeoutSeconds: %s",
            _build_gemini_persona_url(),
            len(body),
            GMS_REQUEST_TIMEOUT_SECONDS,
        )
        response = requests.post(
            _build_gemini_persona_url(),
            data=body,
            headers={
                "Accept": "application/json",
                "Content-Type": "application/json",
                "x-goog-api-key": settings.gms_key,
            },
            timeout=GMS_REQUEST_TIMEOUT_SECONDS,
        )
        body_text = response.text
        body_bytes = response.content

        logger.info(
            "Character persona GMS requests response read - status: %s, bytes: %s, "
            "contentType: %s, contentLength: %s, transferEncoding: %s, preview: %s",
            response.status_code,
            len(body_bytes),
            response.headers.get("content-type"),
            response.headers.get("content-length"),
            response.headers.get("transfer-encoding"),
            body_text[:300],
        )

        if response.status_code >= 400:
            raise LLMException(
                message="Failed to call character persona LLM.",
                data={
                    "status_code": response.status_code,
                    "body": body_text,
                },
            )

        if len(body_bytes) > MAX_GMS_RESPONSE_BYTES:
            raise LLMException(
                message="Character persona LLM response body is too large.",
                data={
                    "maxBytes": MAX_GMS_RESPONSE_BYTES,
                    "actualBytes": len(body_bytes),
                },
            )

        if not body_text.strip():
            raise LLMException(
                message="Character persona LLM response body is empty.",
                data={
                    "status_code": response.status_code,
                    "content_type": response.headers.get("content-type"),
                    "content_length": response.headers.get("content-length"),
                    "transfer_encoding": response.headers.get("transfer-encoding"),
                },
            )

        return body_text
    except requests.RequestException as exc:
        logger.error("Character persona GMS requests network error: %s", exc)
        raise LLMException(
            message="Could not connect to character persona LLM.",
            data={"reason": str(exc)},
        ) from exc
    finally:
        logger.info("Character persona GMS request finished.")


def _build_gemini_persona_url() -> str:
    return (
        f"{settings.gms_gemini_base_url.rstrip('/')}/"
        f"{CHARACTER_PERSONA_MODEL}:generateContent"
    )


def _extract_gemini_text(response_json: dict[str, Any]) -> str:
    texts: list[str] = []
    for candidate in response_json.get("candidates", []):
        content = candidate.get("content", {})
        for part in content.get("parts", []):
            text = part.get("text")
            if isinstance(text, str) and text.strip():
                texts.append(text.strip())

    if texts:
        return "\n".join(texts)

    raise LLMException(
        message="Character persona LLM response does not contain text.",
        data={"response": response_json},
    )


def _extract_json(content: str) -> dict[str, Any]:
    candidates = _collect_json_candidates(content)
    last_error: json.JSONDecodeError | None = None

    decoder = json.JSONDecoder()
    for candidate in candidates:
        stripped_candidate = candidate.strip()
        if not stripped_candidate:
            continue

        try:
            parsed, _ = decoder.raw_decode(stripped_candidate)
        except json.JSONDecodeError as exc:
            last_error = exc
            continue

        if not isinstance(parsed, dict):
            raise LLMException(message="Character persona LLM response must be a JSON object.")

        return parsed

    detail = str(last_error) if last_error else "No JSON object candidate found."
    logger.error("Character persona JSON parse failed: %s | raw=%s", detail, content)
    raise LLMException(
        message="Character persona LLM response is not valid JSON.",
        data={"raw_content": content, "detail": detail},
    )


def _collect_json_candidates(content: str) -> list[str]:
    candidates = [
        match.group(1)
        for match in JSON_CODE_BLOCK_PATTERN.finditer(content)
        if match.group(1).strip()
    ]

    stripped_content = content.strip()
    if stripped_content:
        candidates.append(stripped_content)

    for match in re.finditer(r"\{", content):
        candidates.append(content[match.start():])

    return candidates


def _parse_character_persona(
    llm_json: dict[str, Any],
    request: CharacterPersonaGenerateRequest,
    available_voice_types: list[str],
) -> CharacterPersonaData:
    character = _normalize_character_payload(llm_json)
    if not isinstance(character, dict):
        raise LLMException(message="Character persona response is missing character object.")

    personality = _resolve_personality(character.get("personality"), request)
    object_name = _normalize_object_name(
        _read_required_text(character, "objectName", max_length=50),
        fallback=request.object_name,
    )
    speaking_style = _read_required_text(character, "speakingStyle", max_length=50)
    voice_type = _read_required_text(character, "voiceType", max_length=100)

    if voice_type not in available_voice_types:
        raise LLMException(
            message="Character persona response contains unsupported voiceType.",
            data={"voiceType": voice_type, "availableVoiceTypes": available_voice_types},
        )

    return CharacterPersonaData(
        objectName=object_name,
        personality=personality,
        speakingStyle=speaking_style,
        voiceType=voice_type,
    )


def _normalize_character_payload(llm_json: dict[str, Any]) -> dict[str, Any] | None:
    character = llm_json.get("character")
    if isinstance(character, dict):
        return character

    flat_required_fields = {
        "objectName",
        "personalityId",
        "personalityName",
        "speakingStyle",
        "voiceType",
    }
    if not flat_required_fields.issubset(llm_json.keys()):
        return None

    logger.warning(
        "Character persona response used flat shape. Normalizing to wrapped character shape."
    )
    return {
        "objectName": llm_json.get("objectName"),
        "personality": {
            "personalityId": llm_json.get("personalityId"),
            "personalityName": llm_json.get("personalityName"),
        },
        "speakingStyle": llm_json.get("speakingStyle"),
        "voiceType": llm_json.get("voiceType"),
    }


def _resolve_personality(
    raw_personality: Any,
    request: CharacterPersonaGenerateRequest,
) -> CharacterPersonaPersonalityOption:
    if not isinstance(raw_personality, dict):
        raise LLMException(message="Character persona response is missing personality object.")

    personality_id = raw_personality.get("personalityId")
    if not isinstance(personality_id, int):
        raise LLMException(message="Character persona response contains invalid personalityId.")

    for option in request.available_personalities:
        if option.personality_id == personality_id:
            return CharacterPersonaPersonalityOption(
                personalityId=option.personality_id,
                personalityName=option.personality_name,
            )

    raise LLMException(
        message="Character persona response selected personality outside availablePersonalities.",
        data={"personalityId": personality_id},
    )


def _read_required_text(source: dict[str, Any], field_name: str, max_length: int) -> str:
    value = source.get(field_name)
    if not isinstance(value, str):
        raise LLMException(message=f"Character persona response field {field_name} must be a string.")

    text = value.strip()
    if not text:
        raise LLMException(message=f"Character persona response field {field_name} is empty.")
    if len(text) > max_length:
        raise LLMException(
            message=f"Character persona response field {field_name} exceeds max length.",
            data={"field": field_name, "maxLength": max_length, "actualLength": len(text)},
        )

    return text


def _normalize_object_name(object_name: str, fallback: str | None) -> str:
    normalized = object_name.strip().strip("\"'`“”‘’")
    normalized = re.sub(r"[\[\]{}()（）]", " ", normalized)
    normalized = re.sub(r"\s+", " ", normalized).strip()

    tokens = [
        token
        for token in normalized.split(" ")
        if token and token not in OBJECT_NAME_NOISE_WORDS
    ]
    normalized = " ".join(tokens).strip()

    for suffix in OBJECT_NAME_SUFFIX_NOISE_WORDS:
        normalized = re.sub(rf"\s*{re.escape(suffix)}$", "", normalized).strip()

    normalized = re.sub(r"\s+", " ", normalized).strip()
    if normalized and normalized.lower() not in GENERIC_OBJECT_NAMES:
        return normalized[:50]

    fallback_name = (fallback or "").strip()
    if fallback_name and fallback_name.lower() not in GENERIC_OBJECT_NAMES:
        return fallback_name[:50]

    return object_name.strip()[:50]

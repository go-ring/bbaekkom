import asyncio
import base64
import binascii
import json
import logging
import re
import shutil
import struct
import time
import uuid
import zlib
from dataclasses import dataclass
from pathlib import Path
from http.client import IncompleteRead
from urllib.parse import urljoin
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from fastapi import UploadFile
from PIL import Image

from app.core.concurrency import CHARACTER_IMAGE_SEMAPHORE
from app.core.config import settings
from app.core.executors import run_cpu_io, run_external_api
from app.core.exceptions import LLMException, ValidationException
from app.domains.vision_generator.background_removal import remove_background_with_birefnet
from app.domains.vision_generator.face_parts import extract_face_assets
from app.domains.vision_generator.prompts import DEFAULT_CHARACTER_PROMPT
from app.domains.vision_generator.schemas import (
    CharacterGenerationData,
    CharacterGenerationResponse,
    CharacterImageResponse,
    FacePositionPartResponse,
    FacePositionPartsResponse,
    FacePositionResponse,
    FacePartBoundingBox,
    FacePartImage,
    FacePartPosition,
    GeneratedCharacterImage,
)

logger = logging.getLogger(__name__)
GENERATED_DIR = Path(__file__).resolve().parent / "generated"
ALLOWED_IMAGE_CONTENT_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
GEMINI_PROVIDER = "gemini"
GEMINI_IMAGE_MODEL = "gemini-2.5-flash-image"
GPT_IMAGE_PROVIDER = "gpt-image-1.5"
GPT_IMAGE_SIZE = "1024x1024"
DEFAULT_IMAGE_PROVIDER = GPT_IMAGE_PROVIDER
GPT_IMAGE_RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}
GPT_IMAGE_MAX_ATTEMPTS = 2
GPT_IMAGE_QUALITY_MAX_ATTEMPTS = 2
GPT_IMAGE_MAX_RETRY_DELAY_SECONDS = 60
GPT_IMAGE_DEFAULT_RETRY_DELAY_SECONDS = 5


@dataclass(frozen=True)
class SavedImage:
    file_path: str
    file_name: str
    file_size_bytes: int


@dataclass(frozen=True)
class UploadedImage:
    content: bytes
    mime_type: str
    file_name: str


async def generate_character(
    file: UploadFile | None,
) -> CharacterGenerationResponse:
    uploaded_image = await _read_required_upload_image(file)
    data = await generate_character_image_data(uploaded_image)

    return CharacterGenerationResponse(
        status=200,
        message="캐릭터 이미지 생성 성공",
        data=data,
    )


async def generate_character_image_data_from_bytes(
    image_bytes: bytes,
    mime_type: str,
    file_name: str = "source-image.png",
) -> CharacterGenerationData:
    uploaded_image = _build_required_uploaded_image(
        image_bytes=image_bytes,
        mime_type=mime_type,
        file_name=file_name,
    )
    return await generate_character_image_data(uploaded_image)


async def generate_character_image_data(
    uploaded_image: UploadedImage,
) -> CharacterGenerationData:
    generated_image, _final_prompt = await _generate_image_by_provider(
        provider=DEFAULT_IMAGE_PROVIDER,
        image=uploaded_image,
    )
    try:
        return await run_cpu_io(_build_character_generation_data, generated_image)
    finally:
        _cleanup_generated_image_artifacts(generated_image)


async def generate_gpt_character_image(
    image: UploadedImage,
) -> tuple[GeneratedCharacterImage, str]:
    if not settings.gms_key:
        raise ValidationException(message="GMS_KEY가 설정되어 있지 않습니다.")

    final_prompt = _build_prompt()
    for attempt in range(1, GPT_IMAGE_QUALITY_MAX_ATTEMPTS + 1):
        response_json = await _post_to_gpt_image_edit_with_retry(image, final_prompt)
        generated_image = _extract_gpt_generated_image(response_json)

        try:
            return await run_cpu_io(_attach_saved_image_metadata, generated_image), final_prompt
        except LLMException as error:
            if (error.data or {}).get("reason") != "invalid_face_layout":
                raise

            _cleanup_generated_image_artifacts(generated_image)
            if attempt >= GPT_IMAGE_QUALITY_MAX_ATTEMPTS:
                raise

            logger.warning(
                "Regenerating GPT character image after invalid face layout. attempt=%s/%s data=%s",
                attempt,
                GPT_IMAGE_QUALITY_MAX_ATTEMPTS,
                error.data,
            )

    raise LLMException(message="유효한 캐릭터 얼굴 배치를 생성하지 못했습니다.")


async def _post_to_gpt_image_edit_with_retry(
    image: UploadedImage,
    prompt: str,
) -> dict:
    for attempt in range(1, GPT_IMAGE_MAX_ATTEMPTS + 1):
        try:
            queue_wait_started_at = time.perf_counter()
            async with CHARACTER_IMAGE_SEMAPHORE:
                queue_wait_ms = int((time.perf_counter() - queue_wait_started_at) * 1000)
                request_started_at = time.perf_counter()
                logger.info(
                    "Character image concurrency acquired - provider=%s queueWaitMs=%s",
                    GPT_IMAGE_PROVIDER,
                    queue_wait_ms,
                )
                response = await run_external_api(_post_to_gpt_image_edit, image, prompt)
                logger.info(
                    "Character image external call completed - provider=%s elapsedMs=%s",
                    GPT_IMAGE_PROVIDER,
                    int((time.perf_counter() - request_started_at) * 1000),
                )
                return response
        except LLMException as error:
            status_code = (error.data or {}).get("status_code")
            if (
                attempt >= GPT_IMAGE_MAX_ATTEMPTS
                or status_code not in GPT_IMAGE_RETRYABLE_STATUS_CODES
            ):
                raise

            delay_seconds = _retry_delay_from_llm_error(error)
            logger.warning(
                "Retrying GPT image edit after transient error. attempt=%s/%s status=%s delay=%ss",
                attempt,
                GPT_IMAGE_MAX_ATTEMPTS,
                status_code,
                delay_seconds,
            )
            await asyncio.sleep(delay_seconds)

    raise LLMException(message="gpt-image-1.5 edit API 호출 재시도에 실패했습니다.")


async def generate_character_image(
    image_bytes: bytes,
    mime_type: str,
) -> tuple[GeneratedCharacterImage, str]:
    if not settings.gms_key:
        raise ValidationException(message="GMS_KEY가 설정되어 있지 않습니다.")

    final_prompt = _build_prompt()
    payload = _build_gemini_payload(
        image_bytes=image_bytes,
        mime_type=mime_type,
        prompt=final_prompt,
    )

    queue_wait_started_at = time.perf_counter()
    async with CHARACTER_IMAGE_SEMAPHORE:
        queue_wait_ms = int((time.perf_counter() - queue_wait_started_at) * 1000)
        request_started_at = time.perf_counter()
        logger.info(
            "Character image concurrency acquired - provider=%s queueWaitMs=%s",
            GEMINI_PROVIDER,
            queue_wait_ms,
        )
        response_json = await run_external_api(_post_to_gms, payload)
        logger.info(
            "Character image external call completed - provider=%s elapsedMs=%s",
            GEMINI_PROVIDER,
            int((time.perf_counter() - request_started_at) * 1000),
        )
    image = _extract_generated_image(response_json)
    return await run_cpu_io(_attach_saved_image_metadata, image), final_prompt


async def _generate_image_by_provider(
    provider: str,
    image: UploadedImage,
) -> tuple[GeneratedCharacterImage, str]:
    if provider == GPT_IMAGE_PROVIDER:
        return await generate_gpt_character_image(image=image)

    if provider == GEMINI_PROVIDER:
        return await generate_character_image(
            image_bytes=image.content,
            mime_type=image.mime_type,
        )

    raise ValidationException(
        message="지원하지 않는 이미지 생성 provider입니다.",
        data={
            "provider": provider,
            "supported_providers": [GPT_IMAGE_PROVIDER, GEMINI_PROVIDER],
        },
    )


def _build_prompt() -> str:
    return DEFAULT_CHARACTER_PROMPT


def _build_character_generation_data(
    image: GeneratedCharacterImage,
) -> CharacterGenerationData:
    if image.inpainted_image is None or image.face_position is None:
        raise LLMException(message="캐릭터 얼굴 위치 정보를 생성할 수 없습니다.")

    inpainted_path = Path(image.inpainted_image.file_path)
    if not inpainted_path.exists():
        raise LLMException(
            message="캐릭터 body_inpainted 이미지를 찾을 수 없습니다.",
            data={"image_path": str(inpainted_path)},
        )

    image_bytes = inpainted_path.read_bytes()
    with Image.open(inpainted_path) as inpainted:
        width, height = inpainted.size

    return CharacterGenerationData(
        image=CharacterImageResponse(
            mime_type="image/png",
            width=width,
            height=height,
            base64=base64.b64encode(image_bytes).decode("utf-8"),
        ),
        face_position=_build_face_position_response(
            face_position=image.face_position,
            image_width=width,
            image_height=height,
        ),
    )


def _build_face_position_response(
    face_position: dict[str, FacePartPosition],
    image_width: int,
    image_height: int,
) -> FacePositionResponse:
    return FacePositionResponse(
        parts=FacePositionPartsResponse(
            left_eye=_build_face_position_part(face_position["left_eye"], image_width, image_height),
            right_eye=_build_face_position_part(face_position["right_eye"], image_width, image_height),
            nose=_build_face_position_part(face_position["nose"], image_width, image_height),
            mouth=_build_face_position_part(face_position["mouth"], image_width, image_height),
        )
    )


def _build_face_position_part(
    position: FacePartPosition,
    image_width: int,
    image_height: int,
) -> FacePositionPartResponse:
    return FacePositionPartResponse(
        center_x=round(position.x / image_width, 4),
        center_y=round(position.y / image_height, 4),
        width=round(position.bbox.width / image_width, 4),
        height=round(position.bbox.height / image_height, 4),
        rotation=0,
    )


def _attach_saved_image_metadata(
    image: GeneratedCharacterImage,
) -> GeneratedCharacterImage:
    saved_image = _save_generated_image(image)
    logger.info("Generated character image saved. path=%s", saved_image.file_path)
    processing_image = _remove_generated_background(saved_image)
    image.saved = True
    image.file_path = processing_image.file_path
    image.file_name = processing_image.file_name
    image.file_size_bytes = processing_image.file_size_bytes
    logger.info("Extracting face assets from generated character image. path=%s", processing_image.file_path)
    _attach_face_assets(image, processing_image)
    return image


def _remove_generated_background(saved_image: SavedImage) -> SavedImage:
    if not settings.vision_generator_background_removal_enabled:
        return saved_image

    transparent_path = Path(saved_image.file_path).with_suffix(".png")
    try:
        removed = remove_background_with_birefnet(
            source_path=saved_image.file_path,
            output_path=transparent_path,
        )
    except Exception as error:
        logger.exception(
            "Failed to remove background from generated image. image_path=%s",
            saved_image.file_path,
        )
        raise LLMException(message="캐릭터 이미지 배경 제거에 실패했습니다.") from error

    original_path = Path(saved_image.file_path)
    removed_path = Path(removed.file_path)
    # 배경 제거 결과는 PNG로 저장합니다. 원본과 결과 경로가 다를 때만 생성 직후 원본 파일을 정리합니다.
    if original_path != removed_path:
        try:
            original_path.unlink(missing_ok=True)
        except OSError:
            logger.warning(
                "Failed to delete original generated image after background removal. image_path=%s",
                original_path,
                exc_info=True,
            )

    return SavedImage(
        file_path=removed.file_path,
        file_name=removed.file_name,
        file_size_bytes=removed.file_size_bytes,
    )


def _attach_face_assets(
    image: GeneratedCharacterImage,
    saved_image: SavedImage,
) -> None:
    try:
        assets = extract_face_assets(
            image_path=saved_image.file_path,
            output_root=GENERATED_DIR,
        )
    except Exception as error:
        logger.exception(
            "Failed to extract face assets from generated image. image_path=%s",
            saved_image.file_path,
        )
        raise LLMException(message="캐릭터 얼굴 파츠 추출에 실패했습니다.") from error

    image.face_position = {
        name: FacePartPosition(
            x=position.x,
            y=position.y,
            x_percent=position.x_percent,
            y_percent=position.y_percent,
            bbox=FacePartBoundingBox(
                x=position.bbox.x,
                y=position.bbox.y,
                width=position.bbox.width,
                height=position.bbox.height,
            ),
        )
        for name, position in assets.face_position.items()
    }
    image.face_parts = {
        name: FacePartImage(
            file_path=part.file_path,
            file_name=part.file_name,
            file_size_bytes=part.file_size_bytes,
        )
        for name, part in assets.face_parts.items()
    }
    image.inpainted_image = FacePartImage(
        file_path=assets.inpainted_image.file_path,
        file_name=assets.inpainted_image.file_name,
        file_size_bytes=assets.inpainted_image.file_size_bytes,
    )
    image.face_metadata_path = assets.metadata_path
    image.animation_manifest_path = assets.animation_manifest_path
    _normalize_face_layout(image.face_position, saved_image.file_path)
    _validate_face_layout(image.face_position, saved_image.file_path)


def _normalize_face_layout(
    face_position: dict[str, FacePartPosition],
    image_path: str,
) -> None:
    required_parts = {"left_eye", "right_eye", "nose", "mouth"}
    if required_parts - set(face_position):
        return

    with Image.open(image_path) as source_image:
        image_width, image_height = source_image.size

    nose = face_position["nose"]
    mouth = face_position["mouth"]
    nose_box = nose.bbox
    mouth_box = mouth.bbox
    min_gap = _minimum_nose_mouth_gap(nose_box, image_height)
    target_mouth_top = nose_box.y + nose_box.height + min_gap
    actual_mouth_top = mouth_box.y
    overlap_area = _bbox_overlap_area(nose_box, mouth_box)

    if overlap_area == 0 and actual_mouth_top >= target_mouth_top:
        return

    adjusted_mouth_y = min(target_mouth_top, image_height - mouth_box.height)
    if adjusted_mouth_y <= nose_box.y + nose_box.height:
        return

    adjusted_mouth_x = _clamp(
        nose.x - mouth_box.width // 2,
        0,
        max(0, image_width - mouth_box.width),
    )
    _move_face_part(
        mouth,
        x=adjusted_mouth_x,
        y=adjusted_mouth_y,
        image_width=image_width,
        image_height=image_height,
    )


def _validate_face_layout(
    face_position: dict[str, FacePartPosition],
    image_path: str,
) -> None:
    required_parts = {"left_eye", "right_eye", "nose", "mouth"}
    missing_parts = sorted(required_parts - set(face_position))
    if missing_parts:
        raise LLMException(
            message="캐릭터 얼굴 파츠를 모두 찾지 못했습니다.",
            data={"reason": "invalid_face_layout", "missing_parts": missing_parts},
        )

    with Image.open(image_path) as source_image:
        _width, image_height = source_image.size

    nose = face_position["nose"].bbox
    mouth = face_position["mouth"].bbox
    overlap_area = _bbox_overlap_area(nose, mouth)
    if overlap_area > 0:
        raise LLMException(
            message="캐릭터 코와 입이 겹쳐져 있습니다.",
            data={
                "reason": "invalid_face_layout",
                "issue": "nose_mouth_overlap",
                "overlap_area": overlap_area,
                "nose_bbox": nose.model_dump(),
                "mouth_bbox": mouth.model_dump(),
            },
        )

    nose_bottom = nose.y + nose.height
    mouth_top = mouth.y
    min_gap = _minimum_nose_mouth_gap(nose, image_height)
    actual_gap = mouth_top - nose_bottom
    if actual_gap < min_gap:
        raise LLMException(
            message="캐릭터 코와 입 사이 간격이 너무 좁습니다.",
            data={
                "reason": "invalid_face_layout",
                "issue": "nose_mouth_gap_too_small",
                "actual_gap": actual_gap,
                "min_gap": min_gap,
                "nose_bbox": nose.model_dump(),
                "mouth_bbox": mouth.model_dump(),
            },
        )

    if mouth.y + mouth.height / 2 <= nose.y + nose.height / 2:
        raise LLMException(
            message="캐릭터 입이 코보다 아래에 있지 않습니다.",
            data={
                "reason": "invalid_face_layout",
                "issue": "mouth_not_below_nose",
                "nose_bbox": nose.model_dump(),
                "mouth_bbox": mouth.model_dump(),
            },
        )


def _bbox_overlap_area(
    first: FacePartBoundingBox,
    second: FacePartBoundingBox,
) -> int:
    left = max(first.x, second.x)
    top = max(first.y, second.y)
    right = min(first.x + first.width, second.x + second.width)
    bottom = min(first.y + first.height, second.y + second.height)
    if right <= left or bottom <= top:
        return 0

    return (right - left) * (bottom - top)


def _minimum_nose_mouth_gap(
    nose: FacePartBoundingBox,
    image_height: int,
) -> int:
    return max(16, int(image_height * 0.025), int(nose.height * 0.8))


def _move_face_part(
    part: FacePartPosition,
    x: int,
    y: int,
    image_width: int,
    image_height: int,
) -> None:
    part.bbox.x = x
    part.bbox.y = y
    part.x = x + part.bbox.width // 2
    part.y = y + part.bbox.height // 2
    part.x_percent = part.x / image_width
    part.y_percent = part.y / image_height


def _clamp(value: int, minimum: int, maximum: int) -> int:
    return max(minimum, min(value, maximum))


def _cleanup_generated_image_artifacts(image: GeneratedCharacterImage) -> None:
    # 품질 디버깅이 필요한 경우 생성 원본, 배경 제거 결과, 파츠, 마스크, 메타데이터를 남깁니다.
    if settings.vision_generator_keep_intermediate_files:
        return

    # 정상 응답에는 base64와 좌표만 담기므로, 응답 생성 이후 로컬 중간 산출물은 삭제해도 됩니다.
    paths = [
        image.file_path,
        image.face_metadata_path,
        image.animation_manifest_path,
    ]
    if image.inpainted_image is not None:
        paths.append(image.inpainted_image.file_path)
    if image.face_parts:
        paths.extend(part.file_path for part in image.face_parts.values())

    for path_value in paths:
        if not path_value:
            continue
        try:
            Path(path_value).unlink(missing_ok=True)
        except OSError:
            logger.warning(
                "Failed to delete generated intermediate file. path=%s",
                path_value,
                exc_info=True,
            )

    if image.face_metadata_path:
        face_parts_dir = Path(image.face_metadata_path).parent
        try:
            shutil.rmtree(face_parts_dir, ignore_errors=True)
        except OSError:
            logger.warning(
                "Failed to delete generated face parts directory. path=%s",
                face_parts_dir,
                exc_info=True,
            )


async def _read_required_upload_image(file: UploadFile | None) -> UploadedImage:
    if not file:
        raise ValidationException(
            message="이미지 생성을 위한 업로드 이미지 파일이 필요합니다.",
            data={"field": "file"},
        )

    try:
        image_bytes = await file.read()
    finally:
        await file.close()

    return _build_required_uploaded_image(
        image_bytes=image_bytes,
        mime_type=file.content_type or "",
        file_name=file.filename or "source-image.png",
    )


def _build_required_uploaded_image(
    image_bytes: bytes,
    mime_type: str,
    file_name: str,
) -> UploadedImage:
    if mime_type not in ALLOWED_IMAGE_CONTENT_TYPES:
        raise ValidationException(
            message="지원하지 않는 이미지 형식입니다. jpg, png, webp 이미지만 업로드해주세요.",
            data={"content_type": mime_type},
        )

    if not image_bytes:
        raise ValidationException(message="업로드된 이미지 파일이 비어 있습니다.")

    if len(image_bytes) > MAX_IMAGE_BYTES:
        raise ValidationException(
            message="업로드된 이미지 파일 크기가 허용 범위를 초과했습니다.",
            data={"maxBytes": MAX_IMAGE_BYTES, "actualBytes": len(image_bytes)},
        )

    return UploadedImage(
        content=image_bytes,
        mime_type=mime_type,
        file_name=file_name,
    )


def _build_gemini_payload(
    image_bytes: bytes,
    mime_type: str,
    prompt: str,
) -> dict:
    encoded_image = base64.b64encode(image_bytes).decode("utf-8")

    return {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {
                        "inline_data": {
                            "mime_type": mime_type,
                            "data": encoded_image,
                        }
                    },
                ]
            }
        ],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
        },
    }


def _build_multipart_form_data(
    fields: dict[str, str],
    files: dict[str, UploadedImage],
) -> tuple[bytes, str]:
    boundary = f"----bbaekkom-{uuid.uuid4().hex}"
    body = bytearray()

    for name, value in fields.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(
            f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode("utf-8")
        )
        body.extend(value.encode("utf-8"))
        body.extend(b"\r\n")

    for name, image in files.items():
        body.extend(f"--{boundary}\r\n".encode("utf-8"))
        body.extend(
            (
                f'Content-Disposition: form-data; name="{name}"; '
                f'filename="{image.file_name}"\r\n'
            ).encode("utf-8")
        )
        body.extend(f"Content-Type: {image.mime_type}\r\n\r\n".encode("utf-8"))
        body.extend(image.content)
        body.extend(b"\r\n")

    body.extend(f"--{boundary}--\r\n".encode("utf-8"))
    return bytes(body), boundary


def _post_to_gms(payload: dict) -> dict:
    request = Request(
        _build_gemini_image_generation_url(),
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "x-goog-api-key": settings.gms_key,
        },
        method="POST",
    )

    try:
        with urlopen(request, timeout=90) as response:
            raw_body = response.read()
            body_text = raw_body.decode("utf-8", errors="replace")

            if not body_text.strip():
                raise LLMException(
                    message="이미지 생성 API 응답이 비어 있습니다.",
                    data={
                        "status_code": response.status,
                        "content_type": response.headers.get("content-type"),
                    },
                )

            try:
                return json.loads(body_text)
            except json.JSONDecodeError as error:
                image = _extract_raw_base64_image(body_text)
                if image:
                    return {
                        "candidates": [
                            {
                                "content": {
                                    "parts": [
                                        {
                                            "inlineData": {
                                                "mimeType": image.mime_type,
                                                "data": image.base64_data,
                                            }
                                        }
                                    ]
                                }
                            }
                        ]
                    }

                raw_response_path = _save_raw_response(body_text)
                raise LLMException(
                    message="이미지 생성 API 응답을 JSON으로 해석할 수 없습니다.",
                    data={
                        "status_code": response.status,
                        "content_type": response.headers.get("content-type"),
                        "body_preview": body_text[:1000],
                        "raw_response_path": raw_response_path,
                        "error": str(error),
                    },
                ) from error
    except HTTPError as error:
        error_body = error.read().decode("utf-8", errors="replace")
        logger.error("GMS image generation HTTP error: %s", error_body)
        raise LLMException(
            message="이미지 생성 API 호출에 실패했습니다.",
            data={"status_code": error.code, "body": error_body},
        ) from error
    except URLError as error:
        logger.error("GMS image generation network error: %s", error)
        raise LLMException(
            message="이미지 생성 API에 연결할 수 없습니다.",
            data={"reason": str(error.reason)},
        ) from error


def _post_to_gpt_image_edit(image: UploadedImage, prompt: str) -> dict:
    body, boundary = _build_multipart_form_data(
        fields={
            "model": GPT_IMAGE_PROVIDER,
            "prompt": prompt,
            "n": "1",
            "size": GPT_IMAGE_SIZE,
        },
        files={"image": image},
    )

    request = Request(
        _build_gpt_image_edit_url(),
        data=body,
        headers={
            "Accept": "application/json",
            "Authorization": f"Bearer {settings.gms_key}",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        },
        method="POST",
    )

    try:
        with urlopen(request, timeout=90) as response:
            body_text = _read_response_text(response)

            if not body_text.strip():
                raise LLMException(
                    message="gpt-image-1.5 edit API 응답이 비어 있습니다.",
                    data={
                        "status_code": response.status,
                        "content_type": response.headers.get("content-type"),
                    },
                )

            try:
                return json.loads(body_text)
            except json.JSONDecodeError as error:
                image = _extract_gpt_raw_base64_image(body_text) or _extract_raw_base64_image(body_text)
                if image:
                    return {"data": [{"b64_json": image.base64_data}]}

                raw_response_path = _save_raw_response(body_text)
                raise LLMException(
                    message="gpt-image-1.5 edit API 응답을 JSON으로 해석할 수 없습니다.",
                    data={
                        "status_code": response.status,
                        "content_type": response.headers.get("content-type"),
                        "body_preview": body_text[:1000],
                        "raw_response_path": raw_response_path,
                        "error": str(error),
                    },
                ) from error
    except HTTPError as error:
        error_body = error.read().decode("utf-8", errors="replace")
        logger.error("GPT image edit HTTP error: %s", error_body)
        raise LLMException(
            message="gpt-image-1.5 edit API 호출에 실패했습니다.",
            data={"status_code": error.code, "body": error_body},
        ) from error
    except URLError as error:
        logger.error("GPT image edit network error: %s", error)
        raise LLMException(
            message="gpt-image-1.5 edit API에 연결할 수 없습니다.",
            data={"reason": str(error.reason)},
        ) from error


def _build_gpt_image_edit_url() -> str:
    return urljoin(f"{settings.gms_base_url.rstrip('/')}/", "images/edits")


def _build_gemini_image_generation_url() -> str:
    return f"{settings.gms_gemini_base_url.rstrip('/')}/{GEMINI_IMAGE_MODEL}:generateContent"


def _retry_delay_from_llm_error(error: LLMException) -> int:
    data = error.data or {}
    retry_after = _parse_retry_after_value(data.get("retry_after"))
    if retry_after is None:
        retry_after = _parse_retry_after_from_body(data.get("body"))
    if retry_after is None:
        retry_after = GPT_IMAGE_DEFAULT_RETRY_DELAY_SECONDS
    return min(max(0, retry_after), GPT_IMAGE_MAX_RETRY_DELAY_SECONDS)


def _parse_retry_after_from_body(body_text: object) -> int | None:
    if not isinstance(body_text, str) or not body_text.strip():
        return None
    try:
        body = json.loads(body_text)
    except json.JSONDecodeError:
        return None

    retry_after = body.get("retry_after")
    if retry_after is None and isinstance(body.get("error"), dict):
        retry_after = body["error"].get("retry_after")
    return _parse_retry_after_value(retry_after)


def _parse_retry_after_value(value: object) -> int | None:
    if value is None:
        return None
    try:
        return int(float(str(value).strip()))
    except ValueError:
        return None


def _read_response_text(response) -> str:
    try:
        raw_body = response.read()
    except IncompleteRead as error:
        raw_body = error.partial
        logger.warning(
            "Received incomplete response body. partial_bytes=%s, missing_bytes=%s",
            len(raw_body),
            error.expected,
        )

    return raw_body.decode("utf-8", errors="replace")


def _extract_generated_image(response_json: dict) -> GeneratedCharacterImage:
    for candidate in response_json.get("candidates", []):
        content = candidate.get("content", {})
        for part in content.get("parts", []):
            if part.get("text"):
                logger.debug("Ignoring text part from image generation response.")

            inline_data = part.get("inlineData") or part.get("inline_data")
            if not inline_data:
                continue

            image_data = inline_data.get("data")
            mime_type = inline_data.get("mimeType") or inline_data.get("mime_type")
            if image_data and mime_type:
                return GeneratedCharacterImage(
                    mime_type=mime_type,
                    base64_data=image_data,
                )

    raise LLMException(
        message="이미지 생성 API 응답에서 생성된 이미지를 찾을 수 없습니다.",
        data={"response": response_json},
    )


def _extract_gpt_generated_image(response_json: dict) -> GeneratedCharacterImage:
    for item in response_json.get("data", []):
        image_data = item.get("b64_json")
        if image_data:
            return GeneratedCharacterImage(
                mime_type=_detect_base64_image_mime_type(image_data),
                base64_data=image_data,
            )

        image_url = item.get("url")
        if image_url:
            return _download_generated_image_url(image_url)

    raise LLMException(
        message="gpt-image-1 API 응답에서 생성된 이미지를 찾을 수 없습니다.",
        data={"response": response_json},
    )


def _download_generated_image_url(image_url: str) -> GeneratedCharacterImage:
    request = Request(
        image_url,
        headers={"Accept": "image/png,image/jpeg,image/webp,*/*"},
        method="GET",
    )

    try:
        with urlopen(request, timeout=90) as response:
            image_bytes = response.read()
            mime_type = response.headers.get("content-type", "").split(";")[0].strip()
    except (HTTPError, URLError) as error:
        raise LLMException(
            message="Generated image URL could not be downloaded.",
            data={"url": image_url, "reason": str(error)},
        ) from error

    detected_mime_type = _detect_image_mime_type(image_bytes)
    mime_type = detected_mime_type or mime_type
    if mime_type not in {"image/png", "image/jpeg", "image/jpg", "image/webp"}:
        raise LLMException(
            message="Generated image URL did not return a supported image.",
            data={"url": image_url, "content_type": mime_type},
        )

    return GeneratedCharacterImage(
        mime_type=mime_type,
        base64_data=base64.b64encode(image_bytes).decode("utf-8"),
    )


def _extract_gpt_raw_base64_image(body_text: str) -> GeneratedCharacterImage | None:
    match = re.search(r'"b64_json"\s*:\s*"(?P<data>[A-Za-z0-9+/=]+)', body_text)
    if not match:
        return None

    image_data = match.group("data")
    image_data += "=" * ((4 - len(image_data) % 4) % 4)

    return GeneratedCharacterImage(
        mime_type=_detect_base64_image_mime_type(image_data),
        base64_data=image_data,
    )


def _extract_raw_base64_image(body_text: str) -> GeneratedCharacterImage | None:
    image_data = _extract_base64_like_text(body_text)
    if not image_data:
        return None

    try:
        decoded = base64.b64decode(image_data, validate=True)
    except (ValueError, binascii.Error):
        decoded = None

    if decoded:
        mime_type = _detect_image_mime_type(decoded)
        if mime_type:
            return GeneratedCharacterImage(
                mime_type=mime_type,
                base64_data=image_data,
            )

    reconstructed_png = _reconstruct_png_from_base64_fragment(image_data)
    if reconstructed_png:
        return GeneratedCharacterImage(
            mime_type="image/png",
            base64_data=base64.b64encode(reconstructed_png).decode("utf-8"),
        )

    return None


def _detect_base64_image_mime_type(image_data: str) -> str:
    try:
        decoded = base64.b64decode(image_data, validate=True)
    except (ValueError, binascii.Error) as error:
        raise LLMException(
            message="생성된 이미지 base64 데이터를 디코딩할 수 없습니다.",
        ) from error

    mime_type = _detect_image_mime_type(decoded)
    if not mime_type:
        raise LLMException(message="생성된 이미지 MIME 타입을 확인할 수 없습니다.")

    return mime_type


def _extract_base64_like_text(body_text: str) -> str:
    compact = "".join(body_text.split())
    if not compact:
        return ""

    compact = compact.removesuffix('",').removesuffix('"')
    if compact and set(compact) <= set(
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/="
    ):
        return compact

    matches = re.findall(
        r"[A-Za-z0-9+/]{1000,}={0,2}",
        body_text,
    )
    if not matches:
        return ""

    return max(matches, key=len)


def _reconstruct_png_from_base64_fragment(image_data: str) -> bytes | None:
    for offset in range(4):
        candidate = image_data[offset:]
        candidate += "=" * ((4 - len(candidate) % 4) % 4)

        try:
            decoded = base64.b64decode(candidate, validate=True)
        except (ValueError, binascii.Error):
            continue

        png_bytes = _reconstruct_png_from_decoded_fragment(decoded)
        if png_bytes:
            logger.warning(
                "Reconstructed PNG from a GMS base64 fragment. "
                "base64_offset=%s, decoded_bytes=%s",
                offset,
                len(decoded),
            )
            return png_bytes

    return None


def _reconstruct_png_from_decoded_fragment(decoded: bytes) -> bytes | None:
    first_idat_type_offset = decoded.find(b"IDAT")
    if first_idat_type_offset < 4:
        return None

    position = first_idat_type_offset - 4
    chunks: list[bytes] = []
    idat_payloads: list[bytes] = []

    while position + 12 <= len(decoded):
        chunk_length = struct.unpack(">I", decoded[position : position + 4])[0]
        chunk_type = decoded[position + 4 : position + 8]
        chunk_end = position + 12 + chunk_length

        if chunk_end > len(decoded):
            return None

        chunk = decoded[position:chunk_end]

        if chunk_type == b"IDAT":
            chunks.append(chunk)
            idat_payloads.append(decoded[position + 8 : position + 8 + chunk_length])
        elif chunk_type == b"IEND":
            chunks.append(chunk)
            break
        else:
            return None

        position = chunk_end

    if not chunks or chunks[-1][4:8] != b"IEND" or not idat_payloads:
        return None

    try:
        scanlines = zlib.decompress(b"".join(idat_payloads))
    except zlib.error:
        return None

    dimensions = _infer_png_dimensions(len(scanlines))
    if not dimensions:
        return None

    width, height, color_type = dimensions
    ihdr_data = struct.pack(">IIBBBBB", width, height, 8, color_type, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + _build_png_chunk(b"IHDR", ihdr_data) + b"".join(chunks)


def _infer_png_dimensions(scanline_bytes: int) -> tuple[int, int, int] | None:
    channel_options = (
        (3, 2),
        (4, 6),
        (1, 0),
    )
    common_widths = (1024, 768, 512, 1536, 2048)
    candidates: list[tuple[int, int, int]] = []

    for channels, color_type in channel_options:
        for width in common_widths:
            row_bytes = 1 + (width * channels)
            if scanline_bytes % row_bytes != 0:
                continue

            height = scanline_bytes // row_bytes
            if 1 <= height <= 4096:
                candidates.append((width, height, color_type))

    if not candidates:
        return None

    square_candidates = [candidate for candidate in candidates if candidate[0] == candidate[1]]
    if square_candidates:
        return square_candidates[0]

    return candidates[0]


def _build_png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    checksum = binascii.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", checksum)


def _save_generated_image(image: GeneratedCharacterImage) -> SavedImage:
    GENERATED_DIR.mkdir(parents=True, exist_ok=True)

    extension = _extension_from_mime_type(image.mime_type)
    file_path = GENERATED_DIR / f"character_{uuid.uuid4().hex}.{extension}"
    try:
        image_bytes = base64.b64decode(image.base64_data, validate=True)
    except (ValueError, binascii.Error) as error:
        raise LLMException(
            message="생성된 이미지 base64 데이터를 디코딩할 수 없습니다.",
        ) from error

    file_path.write_bytes(image_bytes)

    file_size_bytes = file_path.stat().st_size
    if file_size_bytes == 0:
        raise LLMException(message="생성된 이미지 파일 저장에 실패했습니다.")

    return SavedImage(
        file_path=str(file_path),
        file_name=file_path.name,
        file_size_bytes=file_size_bytes,
    )


def _save_raw_response(body_text: str) -> str:
    GENERATED_DIR.mkdir(parents=True, exist_ok=True)

    file_path = GENERATED_DIR / f"raw_gms_response_{uuid.uuid4().hex}.txt"
    file_path.write_text(body_text, encoding="utf-8")

    return str(file_path)


def _extension_from_mime_type(mime_type: str) -> str:
    if mime_type == "image/png":
        return "png"
    if mime_type in {"image/jpeg", "image/jpg"}:
        return "jpg"
    if mime_type == "image/webp":
        return "webp"
    return "bin"


def _detect_image_mime_type(image_bytes: bytes) -> str | None:
    if image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if image_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if image_bytes.startswith(b"RIFF") and image_bytes[8:12] == b"WEBP":
        return "image/webp"
    return None

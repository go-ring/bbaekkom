import base64
import json
import logging
import re
import time
from functools import lru_cache

from google.api_core import exceptions as google_exceptions
from google.api_core.client_options import ClientOptions
from google.cloud import texttospeech
from google.oauth2 import service_account

from app.core.concurrency import TTS_SEMAPHORE
from app.core.config import settings
from app.core.executors import run_tts
from app.core.exceptions import TTSProviderException, TTSValidationException
from app.domains.tts.schemas import (
    TtsAudioResponse,
    TtsSynthesizeData,
    TtsSynthesizeRequest,
    TtsSynthesizeResponse,
)
from app.domains.tts.voice_profiles import resolve_voice_profile

logger = logging.getLogger(__name__)

MAX_TTS_PROMPT_BYTES = 4000
MAX_TTS_TOTAL_BYTES = 8000
TTS_RATE_LIMIT_STATUS = 429
TTS_SAFETY_BLOCK_STATUS = 400
TTS_MAX_RETRIES = 2
TTS_RETRY_INITIAL_DELAY_SECONDS = 0.8
TTS_SAFETY_MAX_RETRIES = 1
TTS_SAFETY_RETRY_DELAY_SECONDS = 0.4
TTS_SUPPORT_CODE_PATTERN = re.compile(r"Support codes?:\s*([0-9]+)", re.IGNORECASE)


async def synthesize_speech(request: TtsSynthesizeRequest) -> TtsSynthesizeResponse:
    text = request.text.strip() if request.text else ""
    if not text:
        raise TTSValidationException(message="TTS 변환 대상 텍스트가 필요합니다.")

    profile = resolve_voice_profile(request.voice_type)
    voice_name = profile.voice_name
    style_prompt = profile.style_prompt
    _validate_input_size(text=text, prompt=style_prompt)
    logger.info(
        "TTS request payload - chat_session_id=%s voice_name=%s text=%s text_len=%s style_prompt=%s style_prompt_len=%s",
        request.chat_session_id,
        voice_name,
        text,
        len(text.encode("utf-8")),
        style_prompt,
        len(style_prompt.encode("utf-8")) if style_prompt else 0,
    )

    try:
        queue_wait_started_at = time.perf_counter()
        async with TTS_SEMAPHORE:
            queue_wait_ms = int((time.perf_counter() - queue_wait_started_at) * 1000)
            tts_started_at = time.perf_counter()
            logger.info(
                "TTS concurrency acquired - chat_session_id=%s queueWaitMs=%s",
                request.chat_session_id,
                queue_wait_ms,
            )
            audio_content = await run_tts(
                _generate_tts_audio,
                text=text,
                voice_name=voice_name,
                style_prompt=style_prompt,
            )
            logger.info(
                "TTS synthesis completed - chat_session_id=%s elapsedMs=%s",
                request.chat_session_id,
                int((time.perf_counter() - tts_started_at) * 1000),
            )

        return TtsSynthesizeResponse(
            status=200,
            message="TTS 생성 성공",
            data=TtsSynthesizeData(
                model=settings.cloud_tts_model,
                voiceType=profile.voice_type,
                voiceName=voice_name,
                audio=TtsAudioResponse(
                    contentType=settings.cloud_tts_audio_content_type,
                    encoding=settings.cloud_tts_audio_encoding,
                    sampleRateHertz=settings.cloud_tts_sample_rate_hertz,
                    base64=audio_content,
                ),
            ),
        )
    except TTSProviderException:
        raise
    except Exception as exc:
        logger.exception("Gemini TTS synthesis failed: %s", str(exc))
        raise TTSProviderException(
            message="TTS 생성 중 오류가 발생했습니다.",
            data={"detail": str(exc)},
        ) from exc


def _generate_tts_audio(text: str, voice_name: str, style_prompt: str) -> str:
    max_attempts = TTS_MAX_RETRIES + 1
    safety_retry_count = 0
    for attempt in range(1, max_attempts + 1):
        try:
            return _request_tts_audio(text=text, voice_name=voice_name, style_prompt=style_prompt)
        except Exception as exc:
            if _is_tts_safety_exception(exc):
                support_code = _extract_tts_support_code(exc)
                if safety_retry_count < TTS_SAFETY_MAX_RETRIES:
                    safety_retry_count += 1
                    logger.warning(
                        "Cloud TTS safety block detected. Retrying original input - attempt=%s safetyRetry=%s voice=%s supportCode=%s detail=%s",
                        attempt,
                        safety_retry_count,
                        voice_name,
                        support_code,
                        str(exc),
                    )
                    time.sleep(TTS_SAFETY_RETRY_DELAY_SECONDS)
                    continue

                logger.warning(
                    "Cloud TTS safety block persisted - attempts=%s safetyRetries=%s voice=%s supportCode=%s detail=%s",
                    attempt,
                    safety_retry_count,
                    voice_name,
                    support_code,
                    str(exc),
                )
                raise TTSProviderException(
                    message="TTS 제공자가 입력 내용을 처리할 수 없어 음성 생성에 실패했습니다.",
                    data={
                        "detail": str(exc),
                        "provider_status": TTS_SAFETY_BLOCK_STATUS,
                        "retryable": False,
                        "safety_blocked": True,
                        "support_code": support_code,
                        "attempts": attempt,
                        "safety_retries": safety_retry_count,
                    },
                ) from exc

            if not _is_retryable_tts_exception(exc):
                raise
            if attempt >= max_attempts:
                logger.warning(
                    "Cloud TTS rate limit exhausted - attempts=%s voice=%s detail=%s",
                    attempt,
                    voice_name,
                    str(exc),
                )
                raise TTSProviderException(
                    message="TTS 제공자 요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.",
                    data={
                        "detail": str(exc),
                        "provider_status": TTS_RATE_LIMIT_STATUS,
                        "retryable": True,
                        "attempts": attempt,
                    },
                ) from exc

            delay_seconds = _calculate_retry_delay_seconds(attempt)
            logger.warning(
                "Cloud TTS rate limit detected. Retrying - attempt=%s nextAttempt=%s delaySeconds=%.2f voice=%s",
                attempt,
                attempt + 1,
                delay_seconds,
                voice_name,
            )
            time.sleep(delay_seconds)


def _request_tts_audio(text: str, voice_name: str, style_prompt: str) -> str:
    client = _build_text_to_speech_client()
    synthesis_input = texttospeech.SynthesisInput(text=text, prompt=style_prompt)
    voice = texttospeech.VoiceSelectionParams(
        language_code=settings.cloud_tts_language_code,
        name=voice_name,
        model_name=settings.cloud_tts_model,
    )
    audio_config = texttospeech.AudioConfig(
        audio_encoding=_resolve_audio_encoding(),
        sample_rate_hertz=settings.cloud_tts_sample_rate_hertz,
    )

    response = client.synthesize_speech(
        input=synthesis_input,
        voice=voice,
        audio_config=audio_config,
    )

    if not response.audio_content:
        raise TTSProviderException(message="Cloud TTS 응답 음성 데이터가 비어 있습니다.")

    return base64.b64encode(response.audio_content).decode("utf-8")


def _is_retryable_tts_exception(exc: Exception) -> bool:
    if isinstance(exc, google_exceptions.ResourceExhausted):
        return True

    status_code = getattr(exc, "code", None)
    if callable(status_code):
        status_code = status_code()
    if status_code == TTS_RATE_LIMIT_STATUS:
        return True

    message = str(exc).lower()
    return "429" in message or "resource exhausted" in message


def _is_tts_safety_exception(exc: Exception) -> bool:
    if not isinstance(exc, google_exceptions.InvalidArgument):
        return False

    message = str(exc).lower()
    return (
        "usage guidelines" in message
        or "violates vertex ai" in message
        or "support codes" in message
    )


def _extract_tts_support_code(exc: Exception) -> str | None:
    match = TTS_SUPPORT_CODE_PATTERN.search(str(exc))
    if not match:
        return None
    return match.group(1)


def _calculate_retry_delay_seconds(attempt: int) -> float:
    return TTS_RETRY_INITIAL_DELAY_SECONDS * (2 ** (attempt - 1))


@lru_cache(maxsize=1)
def _build_text_to_speech_client() -> texttospeech.TextToSpeechClient:
    api_endpoint = (
        "texttospeech.googleapis.com"
        if settings.google_cloud_region == "global"
        else f"{settings.google_cloud_region}-texttospeech.googleapis.com"
    )
    credentials, detected_project_id = _load_google_credentials()
    quota_project_id = settings.google_cloud_project or detected_project_id
    if not quota_project_id:
        raise TTSProviderException(message="Google Cloud 프로젝트 ID를 확인할 수 없습니다.")

    if hasattr(credentials, "with_quota_project"):
        credentials = credentials.with_quota_project(quota_project_id)

    return texttospeech.TextToSpeechClient(
        credentials=credentials,
        client_options=ClientOptions(api_endpoint=api_endpoint)
    )


def _load_google_credentials():
    if settings.google_service_account_base64:
        return _load_credentials_from_base64(settings.google_service_account_base64)

    raise TTSProviderException(message="Google Cloud 서비스 계정 인증 정보가 설정되지 않았습니다.")


def _load_credentials_from_base64(encoded_credentials: str):
    try:
        decoded_json = base64.b64decode(encoded_credentials.strip(), validate=True).decode("utf-8")
        service_account_info = json.loads(decoded_json)
        credentials = service_account.Credentials.from_service_account_info(service_account_info)
        return credentials, service_account_info.get("project_id")
    except Exception as exc:
        logger.exception("Google service account base64 decoding failed.")
        raise TTSProviderException(
            message="Google Cloud 서비스 계정 인증 정보를 확인할 수 없습니다.",
            data={"detail": "GOOGLE_SERVICE_ACCOUNT_BASE64 is invalid."},
        ) from exc


def _resolve_audio_encoding() -> texttospeech.AudioEncoding:
    try:
        return getattr(texttospeech.AudioEncoding, settings.cloud_tts_audio_encoding)
    except AttributeError as exc:
        raise TTSValidationException(
            message="지원하지 않는 TTS 오디오 인코딩입니다.",
            data={"audio_encoding": settings.cloud_tts_audio_encoding},
        ) from exc


def _validate_input_size(text: str, prompt: str) -> None:
    text_size = len(text.encode("utf-8"))
    prompt_size = len(prompt.encode("utf-8"))
    total_size = text_size + prompt_size

    if prompt_size > MAX_TTS_PROMPT_BYTES:
        raise TTSValidationException(
            message="TTS 스타일 프롬프트가 허용 길이를 초과했습니다.",
            data={"prompt_bytes": prompt_size, "max_bytes": MAX_TTS_PROMPT_BYTES},
        )

    if total_size > MAX_TTS_TOTAL_BYTES:
        raise TTSValidationException(
            message="TTS 입력 전체 길이가 허용 길이를 초과했습니다.",
            data={
                "text_bytes": text_size,
                "prompt_bytes": prompt_size,
                "total_bytes": total_size,
                "max_bytes": MAX_TTS_TOTAL_BYTES,
            },
        )

import asyncio
import logging
import re
from typing import Any

from app.core.config import settings
from app.core.exceptions import STTModelException, STTValidationException

logger = logging.getLogger(__name__)

_model: Any | None = None
_model_lock = asyncio.Lock()

HANGUL_PATTERN = re.compile(r"[가-힣]")


def _get_qwen_model_name() -> str:
    """환경 설정에 지정된 Qwen3-ASR 모델명을 가져옵니다."""
    return settings.qwen3_asr_model


def _get_qwen_language() -> str | None:
    """
    Qwen3-ASR에 강제할 인식 언어를 가져옵니다.

    빈 문자열이면 모델의 자동 언어 감지를 사용합니다.
    현재 서비스는 한국어 대화를 전제로 하므로 기본값은 Korean입니다.
    """
    language = settings.qwen3_asr_language

    if not language or not language.strip():
        return None

    return language.strip()


def _get_qwen_context() -> str:
    """Qwen3-ASR에 함께 전달할 인식 힌트 문맥을 가져옵니다."""
    return settings.qwen3_asr_context or ""


def _resolve_device_config() -> tuple[Any, str]:
    """
    Qwen3-ASR 모델을 실행할 torch dtype과 device를 결정합니다.

    CUDA가 잡히면 GPU를 사용하고, CUDA가 없을 때는 설정값에 따라 CPU fallback 또는
    명시적인 에러를 발생시킵니다.
    """
    try:
        import torch
    except Exception as exc:
        logger.exception("Qwen3-ASR 실행을 위한 torch import에 실패했습니다.")
        raise STTModelException(
            message="STT 모델 실행 환경을 사용할 수 없습니다.",
            data={"detail": str(exc)},
        ) from exc

    if torch.cuda.is_available():
        logger.info("Qwen3-ASR이 cuda:0을 사용합니다: %s", torch.cuda.get_device_name(0))
        return torch.bfloat16, "cuda:0"

    if settings.qwen3_asr_require_cuda:
        raise STTModelException(
            message="Qwen3-ASR 실행에 CUDA GPU가 필요하지만 사용할 수 없습니다.",
            data={
                "cuda_available": False,
                "torch_version": torch.__version__,
            },
        )

    logger.info("Qwen3-ASR이 CPU를 사용합니다.")
    return torch.float32, "cpu"


def _load_qwen3_asr_model() -> Any:
    """
    Qwen3-ASR 모델을 프로세스당 한 번 로드합니다.

    모델 로드는 비용이 크므로 요청마다 새로 만들지 않고 전역 캐시에 저장합니다.
    """
    try:
        from qwen_asr import Qwen3ASRModel
    except Exception as exc:
        logger.exception("qwen_asr 패키지 import에 실패했습니다.")
        raise STTModelException(
            message="Qwen3-ASR 패키지가 설치되어 있지 않거나 import할 수 없습니다.",
            data={"detail": str(exc), "install": "pip install -U qwen-asr"},
        ) from exc

    dtype, device_map = _resolve_device_config()
    model_name = _get_qwen_model_name()
    logger.info("Qwen3-ASR 모델을 로드합니다: %s", model_name)

    try:
        return Qwen3ASRModel.from_pretrained(
            model_name,
            dtype=dtype,
            device_map=device_map,
            max_inference_batch_size=1,
            max_new_tokens=256,
        )
    except Exception as exc:
        logger.exception("Qwen3-ASR 모델 로드에 실패했습니다.")
        raise STTModelException(
            message="Qwen3-ASR 모델 로드에 실패했습니다.",
            data={"detail": str(exc), "model": model_name},
        ) from exc


async def get_qwen3_asr_model() -> Any:
    """
    비동기 요청 환경에서 Qwen3-ASR 모델 싱글톤을 안전하게 반환합니다.

    여러 요청이 동시에 처음 들어와도 lock으로 모델 로드를 한 번만 수행합니다.
    """
    global _model

    if _model is not None:
        return _model

    async with _model_lock:
        if _model is None:
            _model = await asyncio.to_thread(_load_qwen3_asr_model)

    return _model


async def preload_qwen3_asr_model() -> None:
    await get_qwen3_asr_model()


def _extract_transcription_text(results: Any) -> str:
    """
    qwen-asr 결과 객체에서 실제 텍스트만 안전하게 추출합니다.

    패키지 버전에 따라 결과가 객체, dict, list 형태로 올 수 있어 가능한 형태를
    순서대로 확인합니다.
    """
    if not results:
        return ""

    first_result = results[0] if isinstance(results, list) else results

    if isinstance(first_result, str):
        return first_result.strip()

    text = getattr(first_result, "text", None)

    if isinstance(text, str):
        return text.strip()

    if isinstance(first_result, dict):
        dict_text = first_result.get("text")
        if isinstance(dict_text, str):
            return dict_text.strip()

    return ""


def _extract_transcription_language(results: Any) -> str:
    """qwen-asr 결과 객체에서 모델이 반환한 언어명을 추출합니다."""
    if not results:
        return ""

    first_result = results[0] if isinstance(results, list) else results
    language = getattr(first_result, "language", None)

    if isinstance(language, str):
        return language.strip()

    if isinstance(first_result, dict):
        dict_language = first_result.get("language")
        if isinstance(dict_language, str):
            return dict_language.strip()

    return ""


def _is_valid_korean_transcription(text: str) -> bool:
    """
    한국어 서비스 화면에 표시할 STT 결과인지 확인합니다.

    짧은 무음/잡음 입력에서 모델이 다른 언어로 환각하는 경우가 있어 한글 포함 여부를
    최종적으로 한 번 더 확인합니다.
    """
    return bool(HANGUL_PATTERN.search(text))


def _is_context_leakage(text: str) -> bool:
    """
    Qwen3-ASR가 무음/잡음 입력에서 context 힌트를 결과처럼 반환하는 경우를 막습니다.

    context는 인식 보조 정보일 뿐 사용자 발화로 저장되면 안 됩니다.
    """
    normalized_text = _normalize_text_for_comparison(text)
    normalized_context = _normalize_text_for_comparison(_get_qwen_context())

    if not normalized_text or not normalized_context:
        return False

    return (
        normalized_text == normalized_context
        or normalized_context in normalized_text
        or (
            normalized_text in normalized_context
            and len(normalized_text) >= 20
        )
    )


def _normalize_text_for_comparison(text: str) -> str:
    return re.sub(r"\s+", "", text).strip()


def _run_transcription(model: Any, file_path: str) -> str:
    """Qwen3-ASR 모델에 WAV 파일 경로를 전달해 STT를 수행합니다."""
    results = model.transcribe(
        audio=file_path,
        context=_get_qwen_context(),
        language=_get_qwen_language(),
    )
    language = _extract_transcription_language(results)
    text = _extract_transcription_text(results)
    logger.info("Qwen3-ASR 변환 완료: language=%s text=%s", language or "-", text)

    if not text:
        logger.warning(
            "Qwen3-ASR 결과에 유효한 text가 없습니다: resultType=%s language=%s",
            type(results).__name__,
            language or "-",
        )
        raise STTValidationException(
            message="인식할 수 있는 발화가 없습니다.",
            data={"language": language or None},
        )

    if _is_context_leakage(text):
        logger.warning(
            "STT context가 결과로 반환되어 폐기합니다: text=%s",
            text,
        )
        raise STTValidationException(
            message="인식할 수 있는 발화가 없습니다.",
            data={"language": language or None, "reason": "context_leakage"},
        )

    if not _is_valid_korean_transcription(text):
        logger.warning(
            "한국어가 아닌 STT 결과를 폐기합니다: text=%s",
            text,
        )
        raise STTValidationException(
            message="인식할 수 있는 한국어 발화가 없습니다.",
            data={"language": language or None},
        )

    return text


async def transcribe_preprocessed_audio(file_path: str) -> str:
    """전처리된 WAV 파일을 Qwen3-ASR로 변환합니다."""
    try:
        model = await get_qwen3_asr_model()
        return await asyncio.to_thread(_run_transcription, model, file_path)
    except STTValidationException:
        raise
    except STTModelException:
        raise
    except Exception as exc:
        logger.exception("Qwen3-ASR 추론에 실패했습니다.")
        raise STTModelException(
            message="오디오 STT 변환에 실패했습니다.",
            data={"detail": str(exc)},
        ) from exc

import logging
import os

from app.core.executors import run_cpu_io
from app.core.exceptions import STTModelException, STTValidationException
from app.domains.stt.engine import transcribe_preprocessed_audio
from app.domains.stt.preprocessing import preprocess_for_stt

logger = logging.getLogger(__name__)


async def transcribe_audio(file_path: str) -> str:
    """
    STT 변환 퍼사드입니다.

    외부 호출자는 이 함수 하나만 사용하고, 내부에서 전처리와 STT 엔진 호출을 순서대로 수행합니다.
    """
    preprocessed_path: str | None = None

    try:
        preprocess_result = await run_cpu_io(preprocess_for_stt, file_path)
        preprocessed_path = preprocess_result.file_path
        text = await transcribe_preprocessed_audio(preprocessed_path)
        if not text.strip():
            raise STTValidationException(message="인식할 수 있는 발화가 없습니다.")

        return text
    except STTModelException:
        raise
    except STTValidationException:
        raise
    except Exception as exc:
        logger.exception("STT 파이프라인 실행에 실패했습니다.")
        raise STTModelException(
            message="오디오 STT 변환에 실패했습니다.",
            data={"detail": str(exc)},
        ) from exc
    finally:
        if preprocessed_path and os.path.exists(preprocessed_path):
            os.remove(preprocessed_path)
            logger.info("전처리 WAV 임시 파일 삭제: %s", preprocessed_path)

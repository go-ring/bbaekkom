import logging
import time
from collections.abc import Awaitable, Callable

from app.core.config import settings
from app.core.executors import run_cpu_io
from app.domains.chat.embedding import preload_chat_embedding_model
from app.domains.stt.engine import preload_qwen3_asr_model
from app.domains.stt.preprocessing import preload_silero_vad_model

logger = logging.getLogger(__name__)

PreloadStep = tuple[str, Callable[[], Awaitable[None]]]


async def preload_conversation_models() -> None:
    if not settings.preload_conversation_models_on_startup:
        logger.info("Conversation model preload skipped by configuration.")
        return

    logger.info("Conversation model preload started.")
    started_at = time.perf_counter()
    preload_steps: list[PreloadStep] = [
        ("silero-vad", lambda: run_cpu_io(preload_silero_vad_model)),
        ("chat-embedding", preload_chat_embedding_model),
        ("qwen3-asr", preload_qwen3_asr_model),
    ]

    for name, preload in preload_steps:
        step_started_at = time.perf_counter()
        try:
            await preload()
            logger.info(
                "Conversation model preload completed. model=%s elapsedMs=%s",
                name,
                int((time.perf_counter() - step_started_at) * 1000),
            )
        except Exception as exc:
            logger.exception("Conversation model preload failed. model=%s", name)
            if settings.preload_fail_fast:
                raise RuntimeError(f"Conversation model preload failed: {name}") from exc

    logger.info(
        "Conversation model preload finished. elapsedMs=%s",
        int((time.perf_counter() - started_at) * 1000),
    )

import asyncio

from app.core.config import settings

LLM_SEMAPHORE = asyncio.Semaphore(settings.llm_max_concurrency)
TTS_SEMAPHORE = asyncio.Semaphore(settings.tts_max_concurrency)
CHARACTER_PERSONA_SEMAPHORE = asyncio.Semaphore(settings.character_persona_max_concurrency)
CHARACTER_IMAGE_SEMAPHORE = asyncio.Semaphore(settings.character_image_max_concurrency)


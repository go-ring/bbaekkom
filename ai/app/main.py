from fastapi import FastAPI, Depends
import logging
from contextlib import asynccontextmanager

from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from app.core.model_preload import preload_conversation_models
from app.core.executors import shutdown_executors
from app.core.exceptions import BaseAppException
from app.core.handlers import (
    app_exception_handler,
    validation_exception_handler,
    general_exception_handler
)

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
import redis.asyncio as redis
from app.core.database import get_db
from app.core.redis_client import get_redis

from app.domains.chat.router import router as chat_router
from app.domains.vision_detector.router import router as vision_detector_router
from app.domains.vision_generator.router import router as vision_generator_router
from app.domains.character_generation.router import router as character_generation_router
from app.domains.character_persona.router import router as character_persona_router
from app.domains.stt.router import router as stt_router
from app.domains.tts.router import router as tts_router
from app.domains.report_service.router import router as report_service_router

logging.basicConfig(
    level=logging.WARNING,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)

for logger_name in [
    "app.domains.chat.embedding",
    "app.domains.chat.generation",
    "app.domains.chat.service",
    "app.domains.chat.summary",
    "app.core.model_preload",
    "app.domains.stt.engine",
    "app.domains.tts.service",
    "app.domains.character_generation.service",
    "app.domains.character_persona.service",
    "app.domains.vision_detector.service",
    "app.domains.vision_generator.service",
    "app.domains.vision_generator.background_removal",
    "app.domains.vision_generator.face_parts",
]:
    logging.getLogger(logger_name).setLevel(logging.INFO)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await preload_conversation_models()
    try:
        yield
    finally:
        shutdown_executors()


app = FastAPI(
    title="Bbaekkom AI Server",
    version="0.1.0",
    lifespan=lifespan,
)

# 전역 예외 핸들러 등록
app.add_exception_handler(BaseAppException, app_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(Exception, general_exception_handler)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 라우터 등록
app.include_router(chat_router, prefix="/api/v1/chats", tags=["Chat"])
app.include_router(vision_detector_router, prefix="/api/v1/vision/detect", tags=["Vision Detector"])
app.include_router(vision_generator_router, prefix="/api/v1/vision/generate", tags=["Vision Generator"])
app.include_router(character_generation_router, prefix="/api/v1/characters", tags=["Character Generation"])
app.include_router(character_persona_router, prefix="/api/v1/characters/persona", tags=["Character Persona"])
app.include_router(stt_router, prefix="/api/v1/stt", tags=["STT"])
app.include_router(tts_router, prefix="/api/v1/tts", tags=["TTS"])
app.include_router(report_service_router, prefix="/api/v1/report", tags=["Report Service"])

@app.get("/")
def health_check():
    return {"status": "ok", "message": "AI 서버가 정상적으로 실행 중입니다."}

@app.get("/db-test", tags=["Test"])
async def test_db_connections(
    db: AsyncSession = Depends(get_db),
    redis_client: redis.Redis = Depends(get_redis)
):
    results = {}
    
    # 1. PostgreSQL 연결 테스트
    try:
        result = await db.execute(text("SELECT 1"))
        if result.scalar() == 1:
            results["postgres"] = "🟢 Connected"
        else:
            results["postgres"] = "🔴 Unknown Error"
    except Exception as e:
        results["postgres"] = f"🔴 Failed: {str(e)}"

    # 2. Redis 연결 테스트
    try:
        ping_res = await redis_client.ping()
        if ping_res:
            results["redis"] = "🟢 Connected"
        else:
            results["redis"] = "🔴 Unknown Error"
    except Exception as e:
        results["redis"] = f"🔴 Failed: {str(e)}"
        
    return {"status": "test_complete", "connections": results}

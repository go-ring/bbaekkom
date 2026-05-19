import redis.asyncio as redis
from app.core.config import settings

redis_client = redis.Redis(
    host=settings.redis_host,
    port=settings.redis_port,
    encoding="utf-8",
    decode_responses=True
)

async def get_redis():
    yield redis_client

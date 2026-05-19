from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from app.core.config import settings

# 비동기 PostgreSQL 연결 URL 생성
DATABASE_URL = f"postgresql+asyncpg://{settings.ai_postgres_user}:{settings.ai_postgres_password}@{settings.ai_postgres_host}:{settings.ai_postgres_port}/{settings.ai_postgres_db}"

engine = create_async_engine(DATABASE_URL, echo=False)
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False
)

Base = declarative_base()

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session

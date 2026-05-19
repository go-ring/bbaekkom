import asyncio
import json
import logging
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal, engine
from app.domains.chat.embedding import (
    CHAT_EMBEDDING_MODEL,
    create_chat_message_embeddings,
)

logger = logging.getLogger(__name__)

DEFAULT_BATCH_SIZE = 100


@dataclass(frozen=True)
class ChatMessageEmbeddingTarget:
    chat_message_id: int
    chat_session_id: int
    character_id: int
    content: str
    created_at: datetime


@dataclass(frozen=True)
class BackfillResult:
    scanned: int
    inserted: int
    skipped: int


async def backfill_chat_message_embeddings() -> BackfillResult:
    scanned = 0
    inserted = 0
    skipped = 0

    async with AsyncSessionLocal() as db:
        while True:
            targets = await find_messages_missing_embeddings(
                db=db,
                embedding_model=CHAT_EMBEDDING_MODEL,
                limit=DEFAULT_BATCH_SIZE,
            )
            if not targets:
                break

            scanned += len(targets)
            embeddings = await create_chat_message_embeddings(
                [target.content for target in targets]
            )
            batch_inserted = await insert_chat_message_embeddings(
                db=db,
                targets=targets,
                embeddings=embeddings,
                embedding_model=CHAT_EMBEDDING_MODEL,
            )
            await db.commit()

            inserted += batch_inserted
            skipped += len(targets) - batch_inserted
            print(
                f"embedded batch: scanned={scanned}, "
                f"inserted={inserted}, skipped={skipped}"
            )

    return BackfillResult(
        scanned=scanned,
        inserted=inserted,
        skipped=skipped,
    )


async def find_messages_missing_embeddings(
    *,
    db: AsyncSession,
    embedding_model: str,
    limit: int,
) -> list[ChatMessageEmbeddingTarget]:
    result = await db.execute(
        text(
            """
            SELECT
                m.chat_message_id,
                m.chat_session_id,
                s.character_id,
                m.content,
                m.created_at
            FROM chat_messages m
            JOIN chat_sessions s
              ON s.chat_session_id = m.chat_session_id
            WHERE btrim(m.content) <> ''
              AND NOT EXISTS (
                  SELECT 1
                  FROM chat_message_embeddings e
                  WHERE e.chat_message_id = m.chat_message_id
                    AND e.embedding_model = :embedding_model
              )
            ORDER BY m.chat_message_id ASC
            LIMIT :limit
            """
        ),
        {
            "embedding_model": embedding_model,
            "limit": limit,
        },
    )

    return [
        ChatMessageEmbeddingTarget(
            chat_message_id=int(row["chat_message_id"]),
            chat_session_id=int(row["chat_session_id"]),
            character_id=int(row["character_id"]),
            content=str(row["content"]),
            created_at=row["created_at"],
        )
        for row in result.mappings().all()
    ]


async def insert_chat_message_embeddings(
    *,
    db: AsyncSession,
    targets: list[ChatMessageEmbeddingTarget],
    embeddings: list[list[float]],
    embedding_model: str,
) -> int:
    if len(targets) != len(embeddings):
        raise ValueError(
            f"targets and embeddings length mismatch: "
            f"targets={len(targets)}, embeddings={len(embeddings)}"
        )

    inserted = 0
    for target, embedding in zip(targets, embeddings):
        result = await db.execute(
            text(
                """
                INSERT INTO chat_message_embeddings (
                    chat_message_id,
                    chat_session_id,
                    character_id,
                    embedding_model,
                    embedding_vector,
                    created_at
                )
                VALUES (
                    :chat_message_id,
                    :chat_session_id,
                    :character_id,
                    :embedding_model,
                    CAST(:embedding_vector AS vector),
                    :created_at
                )
                ON CONFLICT (chat_message_id, embedding_model)
                DO NOTHING
                RETURNING embedding_id
                """
            ),
            {
                "chat_message_id": target.chat_message_id,
                "chat_session_id": target.chat_session_id,
                "character_id": target.character_id,
                "embedding_model": embedding_model,
                "embedding_vector": _to_pgvector_literal(embedding),
                "created_at": target.created_at,
            },
        )
        if result.scalar_one_or_none() is not None:
            inserted += 1

    return inserted


def _to_pgvector_literal(embedding: list[float]) -> str:
    return json.dumps(embedding, separators=(",", ":"))


async def main() -> None:
    logging.basicConfig(level=logging.INFO)

    try:
        result = await backfill_chat_message_embeddings()
        print(
            "chat message embedding backfill completed: "
            f"scanned={result.scanned}, inserted={result.inserted}, skipped={result.skipped}, "
            f"model={CHAT_EMBEDDING_MODEL}"
        )
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())

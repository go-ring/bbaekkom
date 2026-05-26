import json
import logging
from datetime import datetime

from sqlalchemy import bindparam
from sqlalchemy import text
from sqlalchemy.engine import RowMapping
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ChatDatabaseException
from app.domains.chat.schemas import (
    ChatSessionPayload,
    SenderType,
    StoredChatMessage,
    StoredChatSession,
)

logger = logging.getLogger(__name__)


async def upsert_chat_session(
    db: AsyncSession,
    session: ChatSessionPayload,
    character_id: int,
) -> None:
    try:
        await db.execute(
            text(
                """
                INSERT INTO chat_sessions (
                    chat_session_id,
                    character_id,
                    is_active,
                    requested_timer_minutes,
                    actual_duration_seconds,
                    started_at,
                    ended_at,
                    conversation_summary
                )
                VALUES (
                    :chat_session_id,
                    :character_id,
                    :is_active,
                    :requested_timer_minutes,
                    :actual_duration_seconds,
                    :started_at,
                    :ended_at,
                    NULL
                )
                ON CONFLICT (chat_session_id)
                DO UPDATE SET
                    character_id = EXCLUDED.character_id,
                    is_active = EXCLUDED.is_active,
                    requested_timer_minutes = EXCLUDED.requested_timer_minutes,
                    actual_duration_seconds = EXCLUDED.actual_duration_seconds,
                    started_at = EXCLUDED.started_at,
                    ended_at = EXCLUDED.ended_at
                """
            ),
            {
                "chat_session_id": session.chat_session_id,
                "character_id": character_id,
                "is_active": session.is_active,
                "requested_timer_minutes": session.requested_timer_minutes,
                "actual_duration_seconds": session.actual_duration_seconds,
                "started_at": session.started_at,
                "ended_at": session.ended_at,
            },
        )
    except Exception as exc:
        logger.exception("Failed to upsert chat session: %s", session.chat_session_id)
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def update_finalized_chat_session(
    db: AsyncSession,
    session: ChatSessionPayload,
    conversation_summary: str | None,
) -> None:
    try:
        result = await db.execute(
            text(
                """
                UPDATE chat_sessions
                SET
                    is_active = :is_active,
                    requested_timer_minutes = :requested_timer_minutes,
                    actual_duration_seconds = :actual_duration_seconds,
                    started_at = :started_at,
                    ended_at = :ended_at,
                    conversation_summary = COALESCE(:conversation_summary, conversation_summary)
                WHERE chat_session_id = :chat_session_id
                """
            ),
            {
                "chat_session_id": session.chat_session_id,
                "is_active": session.is_active,
                "requested_timer_minutes": session.requested_timer_minutes,
                "actual_duration_seconds": session.actual_duration_seconds,
                "started_at": session.started_at,
                "ended_at": session.ended_at,
                "conversation_summary": conversation_summary,
            },
        )
        if result.rowcount == 0:
            logger.warning(
                "Finalize skipped PostgreSQL update because chat session row was not found: %s",
                session.chat_session_id,
            )
    except Exception as exc:
        logger.exception("Failed to finalize chat session: %s", session.chat_session_id)
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def find_chat_session(
    db: AsyncSession,
    chat_session_id: int,
) -> StoredChatSession | None:
    try:
        result = await db.execute(
            text(
                """
                SELECT
                    chat_session_id,
                    character_id,
                    is_active,
                    requested_timer_minutes,
                    actual_duration_seconds,
                    started_at,
                    ended_at,
                    conversation_summary
                FROM chat_sessions
                WHERE chat_session_id = :chat_session_id
                """
            ),
            {"chat_session_id": chat_session_id},
        )
        row = result.mappings().first()
        return _to_stored_chat_session(row) if row else None
    except Exception as exc:
        logger.exception("Failed to find chat session: %s", chat_session_id)
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def insert_chat_message(
    db: AsyncSession,
    chat_session_id: int,
    sender_type: SenderType,
    content: str,
    response_latency_ms: int | None = None,
    is_interrupted: bool = False,
    created_at: datetime | None = None,
) -> StoredChatMessage:
    message_created_at = created_at or datetime.now()
    try:
        result = await db.execute(
            text(
                """
                INSERT INTO chat_messages (
                    chat_session_id,
                    sender_type,
                    content,
                    response_latency_ms,
                    created_at,
                    is_interrupted
                )
                VALUES (
                    :chat_session_id,
                    :sender_type,
                    :content,
                    :response_latency_ms,
                    :created_at,
                    :is_interrupted
                )
                RETURNING
                    chat_message_id,
                    chat_session_id,
                    sender_type,
                    content,
                    response_latency_ms,
                    created_at,
                    is_interrupted
                """
            ),
            {
                "chat_session_id": chat_session_id,
                "sender_type": sender_type.value,
                "content": content,
                "response_latency_ms": response_latency_ms,
                "created_at": message_created_at,
                "is_interrupted": is_interrupted,
            },
        )
        return _to_stored_chat_message(result.mappings().one())
    except Exception as exc:
        logger.exception("Failed to insert chat message: %s", chat_session_id)
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def insert_processed_chat_messages(
    db: AsyncSession,
    chat_session_id: int,
    user_text: str,
    system_text: str,
    response_latency_ms: int,
    is_interrupted: bool,
) -> list[StoredChatMessage]:
    user_message = await insert_chat_message(
        db=db,
        chat_session_id=chat_session_id,
        sender_type=SenderType.USER,
        content=user_text,
        is_interrupted=is_interrupted,
    )
    system_message = await insert_chat_message(
        db=db,
        chat_session_id=chat_session_id,
        sender_type=SenderType.SYSTEM,
        content=system_text,
        response_latency_ms=response_latency_ms,
        is_interrupted=False,
    )
    return [user_message, system_message]


async def insert_chat_message_embeddings(
    db: AsyncSession,
    messages: list[StoredChatMessage],
    character_id: int,
    embeddings: list[list[float]],
    embedding_model: str,
) -> int:
    if len(messages) != len(embeddings):
        raise ChatDatabaseException(
            data={
                "detail": "messages and embeddings length mismatch",
                "message_count": len(messages),
                "embedding_count": len(embeddings),
            }
        )

    inserted = 0
    try:
        for message, embedding in zip(messages, embeddings):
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
                    "chat_message_id": message.chat_message_id,
                    "chat_session_id": message.chat_session_id,
                    "character_id": character_id,
                    "embedding_model": embedding_model,
                    "embedding_vector": _to_pgvector_literal(embedding),
                    "created_at": message.created_at,
                },
            )
            if result.scalar_one_or_none() is not None:
                inserted += 1
        return inserted
    except Exception as exc:
        logger.exception("Failed to insert chat message embeddings.")
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def find_recent_current_messages(
    db: AsyncSession,
    chat_session_id: int,
    limit: int = 10,
) -> list[StoredChatMessage]:
    try:
        result = await db.execute(
            text(
                """
                SELECT *
                FROM (
                    SELECT
                        chat_message_id,
                        chat_session_id,
                        sender_type,
                        content,
                        response_latency_ms,
                        created_at,
                        is_interrupted
                    FROM chat_messages
                    WHERE chat_session_id = :chat_session_id
                    ORDER BY created_at DESC, chat_message_id DESC
                    LIMIT :limit
                ) recent_messages
                ORDER BY created_at ASC, chat_message_id ASC
                """
            ),
            {"chat_session_id": chat_session_id, "limit": limit},
        )
        return [_to_stored_chat_message(row) for row in result.mappings().all()]
    except Exception as exc:
        logger.exception("Failed to find recent chat messages: %s", chat_session_id)
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def find_relevant_messages(
    db: AsyncSession,
    query_embedding: list[float],
    character_id: int,
    embedding_model: str,
    exclude_chat_message_ids: list[int] | None = None,
    limit: int = 5,
    candidate_limit: int = 50,
    min_similarity_score: float = 0.70,
    recency_boost_weight: float = 0.08,
    recency_half_life_days: float = 7.0,
) -> list[StoredChatMessage]:
    """Find relevant chat history as adjacent USER/SYSTEM message pairs.

    `limit` is the maximum number of pairs. The returned list is flattened in
    pair order, so it can contain up to `limit * 2` messages.
    """
    if not query_embedding:
        return []

    excluded_message_ids = exclude_chat_message_ids or []

    try:
        result = await db.execute(
            text(
                """
                WITH nearest_candidates AS (
                    SELECT
                        m.chat_message_id,
                        m.chat_session_id,
                        m.sender_type,
                        m.content,
                        m.response_latency_ms,
                        m.created_at,
                        m.is_interrupted,
                        e.embedding_vector <=> CAST(:query_embedding AS vector) AS distance
                    FROM chat_message_embeddings e
                    JOIN chat_messages m
                      ON m.chat_message_id = e.chat_message_id
                    WHERE e.character_id = :character_id
                      AND e.embedding_model = :embedding_model
                      AND (
                          :excluded_message_ids_is_empty
                          OR m.chat_message_id NOT IN :exclude_chat_message_ids
                      )
                    ORDER BY e.embedding_vector <=> CAST(:query_embedding AS vector)
                    LIMIT :candidate_limit
                ),
                scored_candidates AS (
                    SELECT
                        *,
                        (1 - distance) + (
                            :recency_boost_weight * EXP(
                                -GREATEST(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - created_at)), 0)
                                / :recency_half_life_seconds
                            )
                        ) AS final_score
                    FROM nearest_candidates
                ),
                filtered_candidates AS (
                    SELECT
                        *,
                        ROW_NUMBER() OVER (
                            ORDER BY final_score DESC, created_at DESC, chat_message_id DESC
                        ) AS candidate_rank
                    FROM scored_candidates
                    WHERE final_score >= :min_similarity_score
                ),
                session_messages AS (
                    SELECT
                        m.chat_message_id,
                        m.chat_session_id,
                        m.sender_type,
                        m.content,
                        m.response_latency_ms,
                        m.created_at,
                        m.is_interrupted,
                        LAG(m.chat_message_id) OVER (
                            PARTITION BY m.chat_session_id
                            ORDER BY m.created_at ASC, m.chat_message_id ASC
                        ) AS previous_chat_message_id,
                        LAG(m.sender_type) OVER (
                            PARTITION BY m.chat_session_id
                            ORDER BY m.created_at ASC, m.chat_message_id ASC
                        ) AS previous_sender_type,
                        LEAD(m.chat_message_id) OVER (
                            PARTITION BY m.chat_session_id
                            ORDER BY m.created_at ASC, m.chat_message_id ASC
                        ) AS next_chat_message_id,
                        LEAD(m.sender_type) OVER (
                            PARTITION BY m.chat_session_id
                            ORDER BY m.created_at ASC, m.chat_message_id ASC
                        ) AS next_sender_type
                    FROM chat_messages m
                    WHERE m.chat_session_id IN (
                        SELECT DISTINCT chat_session_id
                        FROM filtered_candidates
                    )
                ),
                candidate_pairs AS (
                    SELECT
                        fc.candidate_rank,
                        fc.final_score,
                        CASE
                            WHEN sm.sender_type = 'USER'
                             AND sm.next_sender_type = 'SYSTEM'
                                THEN sm.chat_message_id
                            WHEN sm.sender_type = 'SYSTEM'
                             AND sm.previous_sender_type = 'USER'
                                THEN sm.previous_chat_message_id
                            ELSE NULL
                        END AS user_message_id,
                        CASE
                            WHEN sm.sender_type = 'USER'
                             AND sm.next_sender_type = 'SYSTEM'
                                THEN sm.next_chat_message_id
                            WHEN sm.sender_type = 'SYSTEM'
                             AND sm.previous_sender_type = 'USER'
                                THEN sm.chat_message_id
                            ELSE NULL
                        END AS system_message_id
                    FROM filtered_candidates fc
                    JOIN session_messages sm
                      ON sm.chat_message_id = fc.chat_message_id
                ),
                deduplicated_pairs AS (
                    SELECT
                        *,
                        ROW_NUMBER() OVER (
                            PARTITION BY user_message_id, system_message_id
                            ORDER BY final_score DESC, candidate_rank ASC
                        ) AS duplicate_rank
                    FROM candidate_pairs
                    WHERE user_message_id IS NOT NULL
                      AND system_message_id IS NOT NULL
                ),
                selected_pairs AS (
                    SELECT
                        *,
                        ROW_NUMBER() OVER (
                            ORDER BY final_score DESC, candidate_rank ASC
                        ) AS pair_rank
                    FROM deduplicated_pairs
                    WHERE duplicate_rank = 1
                    ORDER BY final_score DESC, candidate_rank ASC
                    LIMIT :limit
                ),
                paired_messages AS (
                    SELECT
                        sp.pair_rank,
                        sp.final_score,
                        1 AS pair_message_order,
                        m.chat_message_id,
                        m.chat_session_id,
                        m.sender_type,
                        m.content,
                        m.response_latency_ms,
                        m.created_at,
                        m.is_interrupted
                    FROM selected_pairs sp
                    JOIN chat_messages m
                      ON m.chat_message_id = sp.user_message_id

                    UNION ALL

                    SELECT
                        sp.pair_rank,
                        sp.final_score,
                        2 AS pair_message_order,
                        m.chat_message_id,
                        m.chat_session_id,
                        m.sender_type,
                        m.content,
                        m.response_latency_ms,
                        m.created_at,
                        m.is_interrupted
                    FROM selected_pairs sp
                    JOIN chat_messages m
                      ON m.chat_message_id = sp.system_message_id
                )
                SELECT
                    chat_message_id,
                    chat_session_id,
                    sender_type,
                    content,
                    response_latency_ms,
                    created_at,
                    is_interrupted,
                    final_score AS similarity_score
                FROM paired_messages
                WHERE final_score >= :min_similarity_score
                ORDER BY
                    pair_rank ASC,
                    pair_message_order ASC
                """
            ).bindparams(bindparam("exclude_chat_message_ids", expanding=True)),
            {
                "query_embedding": _to_pgvector_literal(query_embedding),
                "character_id": character_id,
                "embedding_model": embedding_model,
                "exclude_chat_message_ids": excluded_message_ids,
                "excluded_message_ids_is_empty": not excluded_message_ids,
                "limit": limit,
                "candidate_limit": max(candidate_limit, limit * 2),
                "min_similarity_score": min_similarity_score,
                "recency_boost_weight": recency_boost_weight,
                "recency_half_life_seconds": recency_half_life_days * 24 * 60 * 60,
            },
        )
        return [_to_stored_chat_message(row) for row in result.mappings().all()]
    except Exception as exc:
        logger.exception("Failed to find relevant chat messages.")
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def find_recent_chat_sessions(
    db: AsyncSession,
    chat_session_id: int,
    character_id: int,
    limit: int = 3,
) -> list[StoredChatSession]:
    try:
        result = await db.execute(
            text(
                """
                SELECT
                    chat_session_id,
                    character_id,
                    is_active,
                    requested_timer_minutes,
                    actual_duration_seconds,
                    started_at,
                    ended_at,
                    conversation_summary
                FROM chat_sessions
                WHERE character_id = :character_id
                  AND chat_session_id <> :chat_session_id
                ORDER BY started_at DESC, chat_session_id DESC
                LIMIT :limit
                """
            ),
            {
                "chat_session_id": chat_session_id,
                "character_id": character_id,
                "limit": limit,
            },
        )
        return [_to_stored_chat_session(row) for row in result.mappings().all()]
    except Exception as exc:
        logger.exception("Failed to find recent chat sessions: %s", chat_session_id)
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


async def find_all_session_messages(
    db: AsyncSession,
    chat_session_id: int,
) -> list[StoredChatMessage]:
    try:
        result = await db.execute(
            text(
                """
                SELECT
                    chat_message_id,
                    chat_session_id,
                    sender_type,
                    content,
                    response_latency_ms,
                    created_at,
                    is_interrupted
                FROM chat_messages
                WHERE chat_session_id = :chat_session_id
                ORDER BY created_at ASC, chat_message_id ASC
                """
            ),
            {"chat_session_id": chat_session_id},
        )
        return [_to_stored_chat_message(row) for row in result.mappings().all()]
    except Exception as exc:
        logger.exception("Failed to find all session messages: %s", chat_session_id)
        raise ChatDatabaseException(data={"detail": str(exc)}) from exc


def _to_stored_chat_session(row: RowMapping) -> StoredChatSession:
    return StoredChatSession(
        chat_session_id=row["chat_session_id"],
        character_id=row["character_id"],
        is_active=row["is_active"],
        requested_timer_minutes=row["requested_timer_minutes"],
        actual_duration_seconds=row["actual_duration_seconds"],
        started_at=row["started_at"],
        ended_at=row["ended_at"],
        conversation_summary=row["conversation_summary"],
    )


def _to_stored_chat_message(row: RowMapping) -> StoredChatMessage:
    similarity_score = row.get("similarity_score")
    return StoredChatMessage(
        chat_message_id=row["chat_message_id"],
        chat_session_id=row["chat_session_id"],
        sender_type=row["sender_type"],
        content=row["content"],
        response_latency_ms=row["response_latency_ms"],
        created_at=row["created_at"],
        is_interrupted=row["is_interrupted"],
        similarity_score=float(similarity_score) if similarity_score is not None else None,
    )


def _to_pgvector_literal(embedding: list[float]) -> str:
    return json.dumps(embedding, separators=(",", ":"))

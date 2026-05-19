from fastapi import APIRouter, Depends, File, Form, Path, UploadFile, WebSocket
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.redis_client import get_redis
from app.domains.chat.preview_streaming import handle_chat_preview_stream
from app.domains.chat.schemas import (
    ChatMessageProcessResponse,
    ChatSessionFinalizeRequest,
    ChatSessionFinalizeResponse,
    ChatSessionInitRequest,
    ChatSessionInitResponse,
)
from app.domains.chat.service import (
    finalize_chat_session,
    initialize_chat_session,
    parse_bedtime_context,
    parse_smart_things_context,
    process_chat_message,
)

router = APIRouter()


@router.post(
    "/sessions/init",
    response_model=ChatSessionInitResponse,
)
async def init_session(
    request: ChatSessionInitRequest,
    db: AsyncSession = Depends(get_db),
    redis_client: Redis = Depends(get_redis),
) -> ChatSessionInitResponse:
    return await initialize_chat_session(
        db=db,
        redis_client=redis_client,
        request=request,
    )


@router.post(
    "/{chat_session_id}/messages/process",
    response_model=ChatMessageProcessResponse,
)
async def process_message(
    chat_session_id: int = Path(...),
    file: UploadFile = File(...),
    is_interrupted: bool = Form(..., alias="isInterrupted"),
    smart_things: str | None = Form(None, alias="smartThings"),
    bedtime: str | None = Form(None, alias="bedtime"),
    db: AsyncSession = Depends(get_db),
    redis_client: Redis = Depends(get_redis),
) -> ChatMessageProcessResponse:
    return await process_chat_message(
        db=db,
        redis_client=redis_client,
        chat_session_id=chat_session_id,
        file=file,
        is_interrupted=is_interrupted,
        smart_things_context=parse_smart_things_context(smart_things),
        bedtime_context=parse_bedtime_context(bedtime),
    )


@router.websocket("/{chat_session_id}/messages/preview/stream")
async def preview_message_stream(
    websocket: WebSocket,
    chat_session_id: int = Path(...),
) -> None:
    await handle_chat_preview_stream(websocket=websocket, chat_session_id=chat_session_id)


@router.post(
    "/{chat_session_id}/finalize",
    response_model=ChatSessionFinalizeResponse,
)
async def finalize_session(
    request: ChatSessionFinalizeRequest,
    chat_session_id: int = Path(...),
    db: AsyncSession = Depends(get_db),
    redis_client: Redis = Depends(get_redis),
) -> ChatSessionFinalizeResponse:
    return await finalize_chat_session(
        db=db,
        redis_client=redis_client,
        chat_session_id=chat_session_id,
        request=request,
    )

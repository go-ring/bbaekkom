import logging
import time

from fastapi import UploadFile
from redis.asyncio import Redis
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import (
    ChatSessionContextNotFoundException,
    ChatSmartThingsParseException,
    ChatValidationException,
    STTValidationException,
)
from app.domains.chat.cache import (
    delete_chat_session_context,
    find_chat_session_context,
    save_chat_session_context,
)
from app.domains.chat.embedding import CHAT_EMBEDDING_MODEL, create_chat_message_embeddings
from app.domains.chat.generation import generate_chat_reply
from app.domains.chat.repository import (
    find_all_session_messages,
    insert_chat_message_embeddings,
    insert_processed_chat_messages,
    update_finalized_chat_session,
    upsert_chat_session,
)
from app.domains.chat.schemas import (
    Animation,
    BedtimeContext,
    ChatMessageProcessAiData,
    Emotion,
    ChatMessageProcessData,
    ChatMessageProcessMetrics,
    ChatMessageProcessResponse,
    ChatMessageProcessTtsData,
    ChatMessageProcessUserData,
    ChatSessionFinalizeData,
    ChatSessionFinalizeRequest,
    ChatSessionFinalizeResponse,
    ChatSessionInitRequest,
    ChatSessionInitResponse,
    ChatSessionPayload,
    SmartThingsContext,
)
from app.domains.chat.summary import generate_conversation_summary
from app.domains.stt.file_utils import delete_temp_file, save_upload_to_temp_wav
from app.domains.stt.service import transcribe_audio
from app.domains.tts.schemas import TtsSynthesizeRequest
from app.domains.tts.service import synthesize_speech

logger = logging.getLogger(__name__)

STT_RETRY_GUIDE_TEXT = "다시 한번 말해줄래?"


async def initialize_chat_session(
    db: AsyncSession,
    redis_client: Redis,
    request: ChatSessionInitRequest,
) -> ChatSessionInitResponse:
    _validate_init_request(request)

    try:
        await upsert_chat_session(
            db=db,
            session=request.session,
            character_id=request.character.character_id,
        )
        await save_chat_session_context(redis_client=redis_client, request=request)
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    return ChatSessionInitResponse(
        status=200,
        message="대화 세션 컨텍스트 초기화 성공",
        data=None,
    )


async def process_chat_message(
    db: AsyncSession,
    redis_client: Redis,
    chat_session_id: int,
    file: UploadFile,
    is_interrupted: bool,
    smart_things_context: SmartThingsContext | None = None,
    bedtime_context: BedtimeContext | None = None,
) -> ChatMessageProcessResponse:
    if smart_things_context is None:
        smart_things_context = SmartThingsContext()
    if bedtime_context is None:
        bedtime_context = BedtimeContext()
    pipeline_start_time = time.perf_counter()
    context = await _require_chat_session_context(redis_client, chat_session_id)
    wav_path = await save_upload_to_temp_wav(file)

    try:
        try:
            user_text = await transcribe_audio(wav_path)
        except STTValidationException as exc:
            return await _create_stt_retry_guide_response(
                context=context,
                chat_session_id=chat_session_id,
                pipeline_start_time=pipeline_start_time,
                reason=exc.data,
            )

        generation = await generate_chat_reply(
            db=db,
            redis_client=redis_client,
            chat_session_id=chat_session_id,
            user_text=user_text,
            smart_things_context=smart_things_context,
            bedtime_context=bedtime_context,
        )

        tts_start_time = time.perf_counter()
        tts_response = await synthesize_speech(
            TtsSynthesizeRequest(
                text=generation.text,
                voiceType=context.character.voice_type,
                chatSessionId=chat_session_id,
            )
        )
        tts_latency_ms = _elapsed_ms(tts_start_time)
        logger.info(
            "Chat TTS selected - chatSessionId=%s characterId=%s requestedVoiceType=%s resolvedVoiceType=%s voiceName=%s ttsMs=%s textLength=%s",
            chat_session_id,
            context.character.character_id,
            context.character.voice_type,
            tts_response.data.voice_type,
            tts_response.data.voice_name,
            tts_latency_ms,
            len(generation.text),
        )

        saved_messages = await insert_processed_chat_messages(
            db=db,
            chat_session_id=chat_session_id,
            user_text=user_text,
            system_text=generation.text,
            response_latency_ms=generation.metrics.latency_ms,
            is_interrupted=is_interrupted,
        )
        message_embeddings = await create_chat_message_embeddings(
            [message.content for message in saved_messages]
        )
        await insert_chat_message_embeddings(
            db=db,
            messages=saved_messages,
            character_id=context.character.character_id,
            embeddings=message_embeddings,
            embedding_model=CHAT_EMBEDDING_MODEL,
        )
        await db.commit()

        logger.info(
            "Chat message processed - chatSessionId=%s totalMs=%s smartThingsCommands=%s",
            chat_session_id,
            _elapsed_ms(pipeline_start_time),
            len(generation.smart_things_commands),
        )
        return ChatMessageProcessResponse(
            status=200,
            message="대화 메시지 처리 성공",
            data=ChatMessageProcessData(
                user=ChatMessageProcessUserData(text=user_text),
                response=ChatMessageProcessAiData(
                    text=generation.text,
                    emotion=generation.emotion,
                    animation=generation.animation,
                    tts=ChatMessageProcessTtsData(
                        content_type=tts_response.data.audio.content_type,
                        encoding=tts_response.data.audio.encoding,
                        sample_rate_hertz=tts_response.data.audio.sample_rate_hertz,
                        base64=tts_response.data.audio.base64,
                    ),
                    smart_things_commands=generation.smart_things_commands,
                ),
                metrics=ChatMessageProcessMetrics(
                    llm_latency_ms=generation.metrics.latency_ms,
                    prompt_tokens=generation.metrics.prompt_tokens,
                    completion_tokens=generation.metrics.completion_tokens,
                    tts_latency_ms=tts_latency_ms,
                    model=generation.metrics.model,
                    tts_model=settings.cloud_tts_model,
                ),
            ),
        )
    except Exception:
        await db.rollback()
        raise
    finally:
        delete_temp_file(wav_path)


async def finalize_chat_session(
    db: AsyncSession,
    redis_client: Redis,
    chat_session_id: int,
    request: ChatSessionFinalizeRequest,
) -> ChatSessionFinalizeResponse:
    _validate_finalize_request(chat_session_id, request.session)
    context = await find_chat_session_context(redis_client, chat_session_id)
    if context is None:
        logger.warning(
            "Chat session finalize context not found; summary generation will be skipped - chatSessionId=%s",
            chat_session_id,
        )
    logger.info("Chat session finalize started - chatSessionId=%s", chat_session_id)
    conversation_summary: str | None = None

    try:
        messages = await find_all_session_messages(db=db, chat_session_id=chat_session_id)
        logger.info(
            "Chat session finalize messages loaded - chatSessionId=%s messageCount=%s",
            chat_session_id,
            len(messages),
        )
        if context is not None and messages:
            conversation_summary = await generate_conversation_summary(
                chat_session_id=chat_session_id,
                context=context,
                messages=messages,
            )
            logger.info(
                "Chat session finalize summary generated - chatSessionId=%s summaryLength=%s",
                chat_session_id,
                len(conversation_summary),
            )
        elif not messages:
            logger.warning(
                "Chat session finalize messages empty; summary generation skipped - chatSessionId=%s",
                chat_session_id,
            )
        await update_finalized_chat_session(
            db=db,
            session=request.session,
            conversation_summary=conversation_summary,
        )
        await db.commit()
        logger.info("Chat session finalize committed - chatSessionId=%s", chat_session_id)
    except Exception:
        await db.rollback()
        raise

    deleted_context = await delete_chat_session_context(
        redis_client=redis_client,
        chat_session_id=chat_session_id,
    )
    if deleted_context:
        logger.info("Chat session finalize context deleted - chatSessionId=%s", chat_session_id)
    elif context is not None:
        logger.warning(
            "Chat session finalize context was already absent during delete - chatSessionId=%s",
            chat_session_id,
        )

    return ChatSessionFinalizeResponse(
        status=200,
        message="대화 세션 종료 처리 성공",
        data=ChatSessionFinalizeData(
            chat_session_id=chat_session_id,
            conversation_summary=conversation_summary,
        ),
    )


def _validate_init_request(request: ChatSessionInitRequest) -> None:
    if request.session is None:
        raise ChatValidationException(
            message="session 정보는 필수입니다.",
            error_code="CHAT_SESSION_INIT_SESSION_REQUIRED",
        )
    if request.profile is None:
        raise ChatValidationException(
            message="profile 정보는 필수입니다.",
            error_code="CHAT_SESSION_INIT_PROFILE_REQUIRED",
        )
    if request.character is None:
        raise ChatValidationException(
            message="character 정보는 필수입니다.",
            error_code="CHAT_SESSION_INIT_CHARACTER_REQUIRED",
        )
    if request.session.chat_session_id is None:
        raise ChatValidationException(
            message="chat_session_id는 필수입니다.",
            error_code="CHAT_SESSION_INIT_ID_MISSING",
            data={"field": "session.chat_session_id"},
        )
    if request.session.requested_timer_minutes < 1:
        raise ChatValidationException(
            message="requested_timer_minutes는 1 이상이어야 합니다.",
            error_code="CHAT_SESSION_INIT_INVALID_TIMER",
            data={"field": "session.requested_timer_minutes"},
        )


def _validate_finalize_request(path_chat_session_id: int, session: ChatSessionPayload) -> None:
    if session is None:
        raise ChatValidationException(
            message="session 정보는 필수입니다.",
            error_code="CHAT_SESSION_FINALIZE_SESSION_REQUIRED",
        )
    if session.chat_session_id is None:
        raise ChatValidationException(
            message="chat_session_id는 필수입니다.",
            error_code="CHAT_SESSION_FINALIZE_ID_MISSING",
            data={"field": "session.chat_session_id"},
        )
    if path_chat_session_id != session.chat_session_id:
        raise ChatValidationException(
            message="Path의 chat_session_id와 요청 본문의 chat_session_id가 일치하지 않습니다.",
            error_code="CHAT_SESSION_ID_MISMATCH",
        )
    if session.actual_duration_seconds is None or session.actual_duration_seconds < 0:
        raise ChatValidationException(
            message="actual_duration_seconds는 0 이상이어야 합니다.",
            error_code="CHAT_SESSION_FINALIZE_INVALID_DURATION",
            data={"field": "session.actual_duration_seconds"},
        )
    if session.ended_at is None:
        raise ChatValidationException(
            message="ended_at은 필수입니다.",
            error_code="CHAT_SESSION_FINALIZE_ENDED_AT_REQUIRED",
            data={"field": "session.ended_at"},
        )


async def _require_chat_session_context(redis_client: Redis, chat_session_id: int):
    context = await find_chat_session_context(redis_client, chat_session_id)
    if context is None:
        raise ChatSessionContextNotFoundException(chat_session_id)
    return context


def _elapsed_ms(start_time: float) -> int:
    return int((time.perf_counter() - start_time) * 1000)


def parse_smart_things_context(raw: str | None) -> SmartThingsContext:
    if not raw:
        return SmartThingsContext()
    try:
        return SmartThingsContext.model_validate_json(raw)
    except Exception as exc:
        raise ChatSmartThingsParseException(raw=raw) from exc


def parse_bedtime_context(raw: str | None) -> BedtimeContext:
    if not raw:
        return BedtimeContext()
    try:
        return BedtimeContext.model_validate_json(raw)
    except Exception as exc:
        raise ChatSmartThingsParseException(raw=raw) from exc
    
async def _create_stt_retry_guide_response(
    context,
    chat_session_id: int,
    pipeline_start_time: float,
    reason: dict | None,
) -> ChatMessageProcessResponse:
    tts_start_time = time.perf_counter()
    tts_response = await synthesize_speech(
        TtsSynthesizeRequest(
            text=STT_RETRY_GUIDE_TEXT,
            voiceType=context.character.voice_type,
            chatSessionId=chat_session_id,
        )
    )
    tts_latency_ms = _elapsed_ms(tts_start_time)
    logger.info(
        "STT retry guide response generated - chatSessionId=%s characterId=%s requestedVoiceType=%s resolvedVoiceType=%s voiceName=%s ttsMs=%s reason=%s totalMs=%s",
        chat_session_id,
        context.character.character_id,
        context.character.voice_type,
        tts_response.data.voice_type,
        tts_response.data.voice_name,
        tts_latency_ms,
        reason,
        _elapsed_ms(pipeline_start_time),
    )

    return ChatMessageProcessResponse(
        status=200,
        message="STT 재발화 안내 음성 생성 성공",
        data=ChatMessageProcessData(
            persist=False,
            user=None,
            response=ChatMessageProcessAiData(
                text=STT_RETRY_GUIDE_TEXT,
                display_text=STT_RETRY_GUIDE_TEXT,
                tts_text=STT_RETRY_GUIDE_TEXT,
                emotion=Emotion.HAPPY,
                animation=Animation.NOD,
                tts=ChatMessageProcessTtsData(
                    content_type=tts_response.data.audio.content_type,
                    encoding=tts_response.data.audio.encoding,
                    sample_rate_hertz=tts_response.data.audio.sample_rate_hertz,
                    base64=tts_response.data.audio.base64,
                ),
            ),
            metrics=ChatMessageProcessMetrics(
                llm_latency_ms=0,
                prompt_tokens=0,
                completion_tokens=0,
                tts_latency_ms=tts_latency_ms,
                model="stt_retry_guide",
                tts_model=settings.cloud_tts_model,
            ),
        ),
    )

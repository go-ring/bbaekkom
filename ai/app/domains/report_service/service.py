import logging

from app.core.exceptions import ValidationException
from app.domains.report_service.modules.emotion_analyzer import analyze_emotion_state
from app.domains.report_service.modules.parenting_guide_generator import generate_parenting_guide
from app.domains.report_service.modules.word_frequency_analyzer import analyze_word_frequency
from app.domains.report_service.modules.development_analyzer import analyze_development_status
from app.domains.report_service.schemas import (
    DevelopmentStatus,
    EmotionScore,
    EmotionState,
    KeywordData,
    Keywords,
    ReportRequest,
    ReportResponse,
)

logger = logging.getLogger(__name__)


async def _analyze_keywords(request: ReportRequest) -> Keywords:
    child_utterances = [
        msg.content
        for session in request.chat_history
        for msg in session.messages
        if msg.sender_type == "USER"
    ]
    result = await analyze_word_frequency(child_utterances)
    return Keywords(
        total_words_spoken=result.total_words_spoken,
        top_words=[
            KeywordData(keyword=w.word, frequency=w.count)
            for w in result.top_words
        ],
    )


async def _analyze_guide(request: ReportRequest):
    return await generate_parenting_guide(request)


async def _analyze_emotions(request: ReportRequest) -> EmotionState:
    conversation = [
        {"role": "child" if msg.sender_type == "USER" else "ai", "message": msg.content}
        for session in request.chat_history
        for msg in session.messages
    ]
    result = await analyze_emotion_state(conversation)
    return EmotionState(
        emotion_scores=[
            EmotionScore(emotion_name=e.emotion_name, score=e.score)
            for e in result.emotion_scores
        ],
        emotion_summary=result.emotion_summary,
    )


async def _analyze_development(request: ReportRequest) -> DevelopmentStatus:
    conversation = [
        {"role": "child" if msg.sender_type == "USER" else "ai", "message": msg.content}
        for session in request.chat_history
        for msg in session.messages
    ]
    result = await analyze_development_status(conversation, request.birth_date)
    return DevelopmentStatus(
        mlu_score=result.mlu_score,
        mlu_peer_avg_score=result.mlu_peer_avg_score,
        sentence_completeness_pct=result.sentence_completeness_pct,
        context_understanding_score=result.context_understanding_score,
        development_summary=result.development_summary,
    )


async def generate_weekly_report(request: ReportRequest) -> ReportResponse:
    """
    주간 채팅 기록을 4가지 관점(키워드·육아 가이드·감정·발달)으로 분석하여
    종합 리포트를 반환합니다.
    """
    if not request.chat_history:
        raise ValidationException(
            message="대화 기록이 없어 리포트를 생성할 수 없습니다.",
            data={"profile_id": request.profile_id},
        )

    keywords = await _analyze_keywords(request)
    parenting_recommendation = await _analyze_guide(request)
    emotion_state = await _analyze_emotions(request)
    development_status = await _analyze_development(request)

    return ReportResponse(
        profile_id=request.profile_id,
        keywords=keywords,
        parenting_recommendation=parenting_recommendation,
        emotion_state=emotion_state,
        development_status=development_status,
    )

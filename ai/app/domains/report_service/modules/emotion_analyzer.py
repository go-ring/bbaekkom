import logging

from openai import AsyncOpenAI
from pydantic import BaseModel, field_validator

from app.core.config import settings
from app.core.exceptions import LLMException
from app.domains.report_service.constants import EMOTION_LABEL_SET
from app.domains.report_service.prompts import EMOTION_ANALYSIS_PROMPT

logger = logging.getLogger(__name__)

_client = AsyncOpenAI(
    api_key=settings.gms_key,
    base_url=settings.gms_base_url,
)


class _EmotionLLMItem(BaseModel):
    emotion: str
    score: float


class _EmotionLLMResponse(BaseModel):
    """LLM 응답 파싱 및 검증용 내부 모델."""
    emotion_scores: list[_EmotionLLMItem]
    summary_comment: str

    @field_validator("emotion_scores")
    @classmethod
    def validate_emotion_scores(
        cls, v: list[_EmotionLLMItem]
    ) -> list[_EmotionLLMItem]:
        if len(v) != 3:
            raise ValueError(f"감정 항목은 정확히 3개여야 합니다. 받은 수: {len(v)}")
        for item in v:
            if item.emotion not in EMOTION_LABEL_SET:
                raise ValueError(f"유효하지 않은 감정 레이블: {item.emotion}")
            if item.score < 0.0:
                raise ValueError(f"감정 점수는 0 이상이어야 합니다: {item.emotion}={item.score}")
        return v


class TopEmotion(BaseModel):
    emotion_name: str
    score: float  # 정규화 비율 (0.00 ~ 1.00, 상위 3개 합계 = 1.0)


class EmotionScores(BaseModel):
    emotion_scores: list[TopEmotion]  # 상위 3개 감정
    emotion_summary: str              # '\n' 구분 3문장


def validate_emotion_summary(summary: str) -> str:
    lines = summary.split("\n")
    if len(lines) != 3:
        raise ValueError(f"emotion_summary 문장 수 불일치: {len(lines)}개")
    if any(line.strip() == "" for line in lines):
        raise ValueError("emotion_summary 빈 문장 포함")
    return summary


def _format_conversation(conversation: list[dict]) -> str:
    lines = []
    for turn in conversation:
        role = "아이" if turn["role"] == "child" else "AI"
        lines.append(f"{role}: {turn['message']}")
    return "\n".join(lines)


async def _call_llm_analysis(conversation: list[dict]) -> EmotionScores:
    """전체 대화를 단일 LLM 호출로 감정 점수와 요약을 동시에 평가한다."""
    conversation_text = _format_conversation(conversation)
    prompt = EMOTION_ANALYSIS_PROMPT.format(conversation_text=conversation_text)

    try:
        response = await _client.chat.completions.create(
            model=settings.gms_model,
            messages=[{"role": "user", "content": prompt}],
            max_completion_tokens=2000,
            response_format={"type": "json_object"},
        )
        content = (response.choices[0].message.content or "").strip()

        try:
            parsed = _EmotionLLMResponse.model_validate_json(content)
        except Exception:
            logger.error(f"Emotion LLM parse error | raw: {content[:200]}")
            raise LLMException(
                message="감정 분석 LLM 응답 파싱 실패.",
                data={"raw": content[:200]},
            )

        try:
            validate_emotion_summary(parsed.summary_comment)
        except ValueError as e:
            logger.warning(f"emotion_summary 검증 실패 (1차): {e}")
            raise LLMException(
                message=f"emotion_summary 검증 실패: {e}",
                data={"detail": str(e)},
            )

        return EmotionScores(
            emotion_scores=[
                TopEmotion(emotion_name=item.emotion, score=item.score)
                for item in parsed.emotion_scores
            ],
            emotion_summary=parsed.summary_comment,
        )

    except (LLMException, ValueError):
        raise
    except Exception as e:
        logger.exception(f"Emotion LLM error: {e}")
        raise LLMException(
            message="감정 분석 LLM 호출 중 오류가 발생했습니다.",
            data={"detail": str(e)},
        )


async def analyze_emotion_state(conversation: list[dict]) -> EmotionScores:
    """
    전체 대화를 분석하여 상위 3개 감정(백분율)과 요약 코멘트를 반환한다.

    Args:
        conversation: 전체 대화 [{"role": "child"|"ai", "message": str}, ...]

    Returns:
        EmotionScores
    """
    try:
        return await _call_llm_analysis(conversation)
    except LLMException as e:
        logger.warning(f"감정 분석 1차 호출 실패, 재호출: {e}")
        return await _call_llm_analysis(conversation)

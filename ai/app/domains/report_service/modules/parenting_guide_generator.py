"""
LLM 기반 육아 가이드 생성 모듈.

주간 대화 기록을 분석하여 부모용 육아 가이드(ParentingRecommendation)를 생성한다.
"""

import logging
from datetime import date
from typing import List

from openai import AsyncOpenAI
from pydantic import BaseModel

from app.core.config import settings
from app.core.exceptions import LLMException
from app.domains.report_service.prompts import PARENTING_GUIDE_PROMPT
from app.domains.report_service.schemas import (
    Category,
    CategoryContent,
    ChatSession,
    Guide,
    ParentingGuide,
    ParentingRecommendation,
    ReportRequest,
)

logger = logging.getLogger(__name__)

_client = AsyncOpenAI(
    api_key=settings.gms_key,
    base_url=settings.gms_base_url,
)


# ── 내부 LLM 파싱용 모델 ──────────────────────────────────────────────

class _GuideRaw(BaseModel):
    step: int
    title: str
    action: str
    details: List[str]


class _CategoryContentRaw(BaseModel):
    observation: str
    guides: List[_GuideRaw]


class _ParentingGuideRaw(BaseModel):
    category: str
    content: _CategoryContentRaw


class _ParentingGuideLLMResponse(BaseModel):
    parenting_recommendation_summary: str
    parenting_guides: List[_ParentingGuideRaw]


# ── 검증 함수 ──────────────────────────────────────────────────────────

def validate_summary(summary: str) -> str:
    lines = summary.split("\n")
    if len(lines) != 3:
        raise ValueError(f"summary 문장 수 불일치: {len(lines)}개")
    if any(s.strip() == "" for s in lines):
        raise ValueError("summary 빈 문장 포함")
    return summary


def validate_observation(observation: str) -> str:
    lines = observation.split("\n")
    if len(lines) != 2:
        raise ValueError(f"observation 문장 수 불일치: {len(lines)}개")
    if any(o.strip() == "" for o in lines):
        raise ValueError("observation 빈 문장 포함")
    return observation


def validate_guides(guides: List[_GuideRaw], category: str) -> List[_GuideRaw]:
    if len(guides) != 2:
        raise ValueError(f"{category} guides 수 불일치: {len(guides)}개")
    for guide in guides:
        if guide.step not in (1, 2):
            raise ValueError(f"step 범위 오류: {guide.step}")
        if len(guide.details) != 4:
            raise ValueError(f"details 수 불일치: {len(guide.details)}개")
        for detail in guide.details:
            if ":" not in detail:
                raise ValueError(f"details 형식 오류: {detail}")
            parts = detail.split(":", 1)
            if ":" in parts[1]:
                raise ValueError(f"details 본문에 ':' 포함: {detail}")
    return guides


def validate_category(category: str) -> str:
    if category not in ("COMMUNICATION", "EDUCATION"):
        raise ValueError(f"잘못된 category: {category}")
    return category


# ── 헬퍼 함수 ──────────────────────────────────────────────────────────

def _compute_age_description(birth_date: date, today: date) -> str:
    years = today.year - birth_date.year
    months = today.month - birth_date.month
    if today.day < birth_date.day:
        months -= 1
    if months < 0:
        years -= 1
        months += 12
    return f"만 {years}세 {months}개월"


def _build_chat_history_text(chat_history: List[ChatSession]) -> str:
    lines = []
    for i, session in enumerate(chat_history, start=1):
        start = session.start_at.strftime("%Y-%m-%d %H:%M")
        end = session.end_at.strftime("%Y-%m-%d %H:%M") if session.end_at else "진행 중"
        lines.append(f"[세션 {i}] {start} ~ {end}")
        if session.character_info.hidden_prompt:
            lines.append(f"  캐릭터 지침: {session.character_info.hidden_prompt}")
        for msg in session.messages:
            role = "아이" if msg.sender_type == "USER" else "캐릭터"
            lines.append(f"  {role}: {msg.content}")
        lines.append("")
    return "\n".join(lines).strip()


def _validate_llm_response(result: _ParentingGuideLLMResponse) -> None:
    validate_summary(result.parenting_recommendation_summary)
    for guide in result.parenting_guides:
        validate_category(guide.category)
        validate_observation(guide.content.observation)
        validate_guides(guide.content.guides, guide.category)


# ── LLM 호출 ──────────────────────────────────────────────────────────

async def _call_llm_analysis(formatted_prompt: str) -> _ParentingGuideLLMResponse:
    try:
        response = await _client.chat.completions.create(
            model=settings.gms_model,
            messages=[{"role": "user", "content": formatted_prompt}],
            max_completion_tokens=4000,
            response_format={"type": "json_object"},
        )
        content = response.choices[0].message.content or ""
        content = content.strip()

        try:
            parsed = _ParentingGuideLLMResponse.model_validate_json(content)
        except Exception:
            logger.error(f"Parenting guide LLM parse error | raw: {content[:200]}")
            raise LLMException(
                message="육아 가이드 LLM 응답 파싱 실패.",
                data={"raw": content[:200]},
            )

        try:
            _validate_llm_response(parsed)
        except ValueError as e:
            logger.warning(f"육아 가이드 검증 실패 (1차): {e}")
            raise LLMException(
                message=f"육아 가이드 검증 실패: {e}",
                data={"detail": str(e)},
            )

        return parsed

    except LLMException:
        raise
    except Exception as e:
        logger.exception(f"Parenting guide LLM error: {e}")
        raise LLMException(
            message="육아 가이드 LLM 호출 중 오류가 발생했습니다.",
            data={"detail": str(e)},
        )


# ── 후처리 ──────────────────────────────────────────────────────────────

def _postprocess(llm_result: _ParentingGuideLLMResponse) -> ParentingRecommendation:
    guides = []
    for raw_guide in llm_result.parenting_guides:
        assembled_guides = []
        for raw_step in raw_guide.content.guides:
            assembled_guides.append(
                Guide(
                    step=raw_step.step,
                    title=raw_step.title,
                    action=raw_step.action,
                    details=raw_step.details,
                )
            )
        guides.append(
            ParentingGuide(
                category=Category(raw_guide.category),
                content=CategoryContent(
                    observation=raw_guide.content.observation,
                    guides=assembled_guides,
                ),
            )
        )
    return ParentingRecommendation(
        parenting_recommendation_summary=llm_result.parenting_recommendation_summary,
        parenting_guides=guides,
    )


# ── 공개 인터페이스 ───────────────────────────────────────────────────────

async def generate_parenting_guide(request: ReportRequest) -> ParentingRecommendation:
    """
    주간 대화 기록을 LLM으로 분석해 육아 가이드를 반환합니다.

    Args:
        request: 프로필 정보와 주간 대화 기록이 담긴 요청 객체.

    Returns:
        ParentingRecommendation 객체.
    """
    today = date.today()
    age_description = _compute_age_description(request.birth_date, today)
    chat_history_text = _build_chat_history_text(request.chat_history)

    all_dates = [s.start_at.date() for s in request.chat_history]
    period_start = min(all_dates).isoformat()
    period_end = max(all_dates).isoformat()

    formatted_prompt = PARENTING_GUIDE_PROMPT.format(
        child_name=request.name,
        birth_date=request.birth_date.isoformat(),
        current_date=today.isoformat(),
        age_description=age_description,
        development_level=request.development_level,
        period_start=period_start,
        period_end=period_end,
        chat_history_text=chat_history_text,
    )

    try:
        result = await _call_llm_analysis(formatted_prompt)
    except LLMException as e:
        logger.warning(f"육아 가이드 1차 호출 실패, 재호출: {e}")
        result = await _call_llm_analysis(formatted_prompt)

    return _postprocess(result)

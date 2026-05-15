"""
언어 발달 지표 분석 모듈.

현재 구현:
  - Rule-based 발화 전처리 (괄호 제거, 간투어 제외 등)
  - LLM 발화 선정 (자발화 분석 기준, temperature=0)
  - MLU-m (형태소 단위 평균 발화 길이) + Rule 문장 완성도 — Kiwi 단일 루프
  - MLU 또래 평균 (mlu_peer_avg_score) — 연령별 고정 테이블
  - 문장 완성도 % — LLM (Rule 교차 검증)
  - 맥락 이해도 (0~100점) — LLM
  - 발달 요약 — LLM
"""

import json
import logging
import re
from datetime import date

from kiwipiepy import Kiwi
from openai import AsyncOpenAI
from pydantic import BaseModel, field_validator

from app.core.config import settings
from app.core.executors import run_cpu_io
from app.core.exceptions import LLMException
from app.domains.report_service.prompts import DEVELOPMENT_ANALYSIS_PROMPT, UTTERANCE_FILTER_PROMPT

logger = logging.getLogger(__name__)

_kiwi = Kiwi()
_MLU_CAP: float = 10.0
_CROSS_VALIDATION_THRESHOLD: float = 30.0
# SF: 마침표/물음표/느낌표, SP: 쉼표/콜론, SS: 따옴표/괄호, SE: 줄임표, SO: 붙임표, SW: 기타 기호
_PUNCTUATION_TAGS: frozenset[str] = frozenset({"SF", "SP", "SS", "SE", "SO", "SW"})
_FILLER_WORDS: frozenset[str] = frozenset({"있잖아", "음", "어", "아", "오", "그"})
_MLU_NORMS: list[tuple[tuple[int, int], float]] = [
    ((24, 29), 3.13),
    ((30, 35), 4.35),
    ((36, 41), 5.02),
    ((42, 47), 5.70),
    ((48, 53), 6.53),
    ((54, 59), 7.76),
    ((60, 65), 8.11),
    ((66, 71), 9.09),
]

_client = AsyncOpenAI(
    api_key=settings.gms_key,
    base_url=settings.gms_base_url,
)


class _DevelopmentLLMResponse(BaseModel):
    sentence_completeness_pct: float
    context_understanding_score: float
    development_summary: str

    @field_validator("sentence_completeness_pct")
    @classmethod
    def check_sentence_completeness_range(cls, v: float) -> float:
        if not (0.0 <= v <= 100.0):
            raise ValueError(f"sentence_completeness_pct 범위 초과: {v}")
        return v

    @field_validator("context_understanding_score")
    @classmethod
    def check_context_understanding_range(cls, v: float) -> float:
        if not (0.0 <= v <= 100.0):
            raise ValueError(f"context_understanding_score 범위 초과: {v}")
        return v


class DevelopmentStatusResult(BaseModel):
    mlu_score: float
    mlu_peer_avg_score: float
    sentence_completeness_pct: float
    context_understanding_score: float
    development_summary: str

    @field_validator("mlu_peer_avg_score")
    @classmethod
    def check_mlu_peer_avg_range(cls, v: float) -> float:
        if not (0.0 <= v <= 10.0):
            raise ValueError(f"mlu_peer_avg_score 범위 초과: {v}")
        return v


def _calc_age_months(birth_date: date) -> int:
    today = date.today()
    return (today.year - birth_date.year) * 12 + (today.month - birth_date.month)


def _get_mlu_peer_avg(birth_date: date) -> float:
    age_months = _calc_age_months(birth_date)
    if age_months < 24:
        return 0.0
    if age_months >= 72:
        return 10.0
    for (start, end), avg in _MLU_NORMS:
        if start <= age_months <= end:
            return avg
    return 0.0


def _extract_utterances(conversation: list[dict]) -> list[str]:
    return [turn["message"] for turn in conversation if turn["role"] == "child"]


def _format_conversation(conversation: list[dict]) -> str:
    lines = []
    for turn in conversation:
        role = "아이" if turn["role"] == "child" else "AI"
        lines.append(f"{role}: {turn['message']}")
    return "\n".join(lines)


def _rule_preprocess(utterances: list[str]) -> list[str]:
    """Rule-based 전처리 (a~e 순서 적용)."""
    seen: set[str] = set()
    result: list[str] = []
    for utt in utterances:
        # a. 괄호 안 내용 제거
        cleaned = re.sub(r"\([^)]*\)", "", utt).strip()
        # b. 불명료한 발화 제외 (원본 기준)
        if re.fullmatch(r"\(\*+\)", utt.strip()):
            continue
        # c. 간투어만으로 이루어진 발화 제외
        words = set(cleaned.split())
        if words and words.issubset(_FILLER_WORDS):
            continue
        # d. 길이 2 미만 제외
        if len(cleaned) < 2:
            continue
        # e. 중복 제거 (첫 번째 유지)
        if cleaned in seen:
            continue
        seen.add(cleaned)
        result.append(cleaned)
    return result


def _compute_rule_metrics(utterances: list[str]) -> tuple[float, float]:
    """
    MLU-m과 Rule 기반 문장 완성도를 단일 Kiwi 루프에서 계산합니다.
    동기 함수 — run_in_executor에서 실행.

    Returns:
        (mlu_score, rule_sentence_completeness_pct) 튜플.
    """
    if not utterances:
        return 0.0, 0.0

    total_morphemes = 0
    predicate_count = 0

    for utt in utterances:
        tokens = _kiwi.tokenize(utt)
        content_tokens = [t for t in tokens if t.tag not in _PUNCTUATION_TAGS]
        total_morphemes += len(content_tokens)
        if any(t.tag.startswith("V") for t in content_tokens):
            predicate_count += 1

    mlu = round(min(total_morphemes / len(utterances), _MLU_CAP), 2)
    rule_pct = (predicate_count / len(utterances)) * 100
    return mlu, rule_pct


def validate_development_summary(summary: str) -> str:
    lines = summary.split("\n")
    if len(lines) != 3:
        raise ValueError(f"development_summary 문장 수 불일치: {len(lines)}개")
    if any(line.strip() == "" for line in lines):
        raise ValueError("development_summary 빈 문장 포함")
    return summary


async def _llm_select_utterances(utterances: list[str]) -> list[str]:
    """LLM으로 유효 발화 선정 (자발화 분석 기준). 실패 시 입력 그대로 반환."""
    if not utterances:
        return []

    utterances_text = "\n".join(f"{i + 1}. {u}" for i, u in enumerate(utterances))
    prompt = UTTERANCE_FILTER_PROMPT.format(
        total=len(utterances),
        utterances_text=utterances_text,
    )

    try:
        response = await _client.chat.completions.create(
            model=settings.gms_model,
            messages=[{"role": "user", "content": prompt}],
            max_completion_tokens=2000,
            response_format={"type": "json_object"},
        )
        content = response.choices[0].message.content or ""
        parsed = json.loads(content.strip())
        filtered = parsed.get("valid_utterances")
        if isinstance(filtered, list) and filtered:
            return filtered
        return utterances
    except Exception as e:
        logger.warning(f"발화 선정 LLM 실패, rule 결과 사용: {e}")
        return utterances


async def _call_llm_analysis(
    conversation: list[dict],
    valid_utterances: list[str],
) -> _DevelopmentLLMResponse:
    """유효 발화 + 전체 대화를 LLM에 전달하여 발달 지표를 평가합니다."""
    conversation_text = _format_conversation(conversation)
    valid_utterances_text = "\n".join(f"{i + 1}. {u}" for i, u in enumerate(valid_utterances))
    prompt = DEVELOPMENT_ANALYSIS_PROMPT.format(
        conversation_text=conversation_text,
        valid_utterances_text=valid_utterances_text,
    )

    try:
        response = await _client.chat.completions.create(
            model=settings.gms_model,
            messages=[{"role": "user", "content": prompt}],
            max_completion_tokens=3000,
            response_format={"type": "json_object"},
        )
        content = response.choices[0].message.content or ""
        parsed = _DevelopmentLLMResponse.model_validate_json(content.strip())
        validate_development_summary(parsed.development_summary)
        return parsed

    except (LLMException, ValueError):
        raise
    except Exception as e:
        logger.error(f"Development LLM parse error: {e}")
        raise LLMException(
            message="언어 발달 LLM 응답 파싱 실패.",
            data={"detail": str(e)},
        )


async def _postprocess(
    llm_result: _DevelopmentLLMResponse,
    rule_pct: float,
    conversation: list[dict],
    valid_utterances: list[str],
) -> tuple[float, float, str]:
    """
    Rule-LLM 교차 검증 후 최종 sentence_completeness_pct, context_understanding_score,
    development_summary를 반환합니다.
    """
    llm_pct = llm_result.sentence_completeness_pct

    if abs(rule_pct - llm_pct) >= _CROSS_VALIDATION_THRESHOLD:
        logger.warning(
            f"문장 완성도 교차 검증 차이 큼 (rule={rule_pct:.1f}, llm={llm_pct:.1f}), LLM 재호출"
        )
        try:
            retry = await _call_llm_analysis(conversation, valid_utterances)
            llm_pct_retry = retry.sentence_completeness_pct
            if abs(rule_pct - llm_pct_retry) >= _CROSS_VALIDATION_THRESHOLD:
                logger.warning(
                    f"재호출 후에도 차이 큼 (rule={rule_pct:.1f}, llm={llm_pct_retry:.1f}), rule 우선 적용"
                )
                llm_pct = rule_pct
            else:
                llm_pct = llm_pct_retry
                llm_result = retry
        except (LLMException, ValueError):
            logger.warning("재호출 실패, rule 우선 적용")
            llm_pct = rule_pct

    final_pct = min(round(rule_pct * 0.4 + llm_pct * 0.6, 1), 100.0)
    context_score = round(llm_result.context_understanding_score, 1)

    # development_summary 검증 및 재시도
    try:
        summary = validate_development_summary(llm_result.development_summary)
    except ValueError:
        logger.warning("development_summary 검증 실패, LLM 재호출")
        try:
            retry = await _call_llm_analysis(conversation, valid_utterances)
            summary = validate_development_summary(retry.development_summary)
        except (LLMException, ValueError) as e:
            raise LLMException(
                message="development_summary 재호출 후에도 검증 실패.",
                data={"detail": str(e)},
            )

    return final_pct, context_score, summary


async def analyze_development_status(
    conversation: list[dict],
    birth_date: date,
) -> DevelopmentStatusResult:
    """
    전체 대화를 분석하여 언어 발달 지표를 반환합니다.

    Args:
        conversation: 전체 대화 [{"role": "child"|"ai", "message": str}, ...]
        birth_date: 아이 생년월일 (또래 평균 MLU 계산에 사용)

    Returns:
        DevelopmentStatusResult
    """
    utterances = _extract_utterances(conversation)
    rule_filtered = _rule_preprocess(utterances)

    valid_utterances = await _llm_select_utterances(rule_filtered)

    mlu_score, rule_pct = await run_cpu_io(_compute_rule_metrics, valid_utterances)

    mlu_peer_avg_score = _get_mlu_peer_avg(birth_date)

    llm_result = await _call_llm_analysis(conversation, valid_utterances)

    final_pct, context_score, summary = await _postprocess(
        llm_result, rule_pct, conversation, valid_utterances
    )

    return DevelopmentStatusResult(
        mlu_score=mlu_score,
        mlu_peer_avg_score=mlu_peer_avg_score,
        sentence_completeness_pct=final_pct,
        context_understanding_score=context_score,
        development_summary=summary,
    )

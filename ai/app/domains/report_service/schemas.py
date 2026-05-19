from datetime import date, datetime
from enum import Enum
from typing import List, Optional

from pydantic import BaseModel, Field

# -- Request Schema --

class Category(str, Enum):
    COMMUNICATION = "COMMUNICATION"
    EDUCATION = "EDUCATION"


class CharacterInfo(BaseModel):
    character_id: int
    personality_name: str
    hidden_prompt: Optional[List[str]] = None


class Message(BaseModel):
    chat_message_id: int
    sender_type: str
    content: str


class ChatSession(BaseModel):
    chat_session_id: int
    start_at: datetime
    end_at: datetime
    character_info: CharacterInfo
    messages: List[Message]


class ReportRequest(BaseModel):
    profile_id: int
    name: str
    birth_date: date
    gender: str
    development_level: int
    chat_history: List[ChatSession]


# -- Response Schema --

# 키워드 빈도 분석
class KeywordData(BaseModel):
    keyword: str = Field(description="빈도 상위 키워드")
    frequency: int = Field(description="해당 키워드 등장 횟수")


class Keywords(BaseModel):
    total_words_spoken: int = Field(description="이번 주 아이의 총 발화 형태소 수")
    top_words: List[KeywordData] = Field(description="빈도 상위 키워드 목록 - 총 10개")


# 육아 가이드
class Guide(BaseModel):
    step: int = Field(description="가이드 단계 번호")
    title: str = Field(description="단계 제목")
    action: str = Field(description="핵심 행동 한 줄 요약")
    details: List[str] = Field(description="'레이블: 내용' 형식의 세부 실천 항목 4개")


class CategoryContent(BaseModel):
    observation: str = Field(description="아이 행동 관찰 2문장 (\\n 구분)")
    guides: List[Guide] = Field(description="단계별 가이드 2개")


class ParentingGuide(BaseModel):
    category: Category = Field(description="가이드 카테고리 (COMMUNICATION / EDUCATION)")
    content: CategoryContent = Field(description="관찰 및 단계별 가이드")


class ParentingRecommendation(BaseModel):
    parenting_recommendation_summary: str = Field(
        description="육아 가이드 전체 요약 3문장 (\\n 구분)"
    )
    parenting_guides: List[ParentingGuide] = Field(
        description="COMMUNICATION, EDUCATION 순서의 가이드 2개"
    )


# 감정 상태
class EmotionScore(BaseModel):
    emotion_name: str = Field(description="감정 이름 (예: CURIOSITY, HAPPINESS)")
    score: float = Field(description="감정 강도 (0.0 ~ 1.0)")


class EmotionState(BaseModel):
    emotion_scores: List[EmotionScore] = Field(description="주요 감정별 점수 목록 - 가장 우세한 감정 3개에 대한 각각의 비율")
    emotion_summary: str = Field(description="이번 주 감정 상태 요약")


# 언어 발달 지표
class DevelopmentStatus(BaseModel):
    mlu_score: float = Field(description="형태소 기준 평균 발화 길이 (MLU-m), Max 10.0. 10.0 이상은 10.0으로 저장되며 UI에서 '10.0+'로 표시")
    mlu_peer_avg_score: float = Field(description="또래 평균 MLU-m. 24개월 미만은 0.0, 72개월 이상은 10.0(UI: '10+')")
    sentence_completeness_pct: float = Field(description="완전한 문장 사용 비율 (%)")
    context_understanding_score: float = Field(description="문맥 이해 점수 (0.0 ~ 100.0)")
    development_summary: str = Field(description="이번 주 언어 발달 상태 요약")


# 최종 응답
class ReportResponse(BaseModel):
    profile_id: int = Field(description="아이 프로필 ID")
    keywords: Keywords = Field(description="이번 주 발화 키워드 빈도 분석 결과")
    parenting_recommendation: ParentingRecommendation = Field(description="카테고리별 육아 가이드")
    emotion_state: EmotionState = Field(description="이번 주 감정 상태 분석 결과")
    development_status: DevelopmentStatus = Field(description="언어 발달 지표")


class ReportApiResponse(BaseModel):
    status: int
    message: str
    data: ReportResponse
from datetime import date, datetime
from enum import Enum

from pydantic import BaseModel, ConfigDict, Field, model_serializer 


class Gender(str, Enum):
    MALE = "MALE"
    FEMALE = "FEMALE"


class Emotion(str, Enum):
    ANGRY = "ANGRY"
    CRY = "CRY"
    BORING = "BORING"
    HAPPY = "HAPPY"
    LAUGHING = "LAUGHING"
    SLEEPING = "SLEEPING"
    AWAKENING = "AWAKENING"


class SenderType(str, Enum):
    USER = "USER"
    SYSTEM = "SYSTEM"


class Animation(str, Enum):
    BOUNCE = "BOUNCE"
    WAVE = "WAVE"
    NOD = "NOD"
    SHAKE = "SHAKE"
    LAUGHROLL = "LAUGHROLL"
    HAPPYJUMP = "HAPPYJUMP"
    NONE = "NONE"


class SmartThingsAction(str, Enum):
    SWITCH = "SWITCH"
    SET_BRIGHTNESS = "SET_BRIGHTNESS"
    SET_COLOR = "SET_COLOR"
    SET_COLOR_TEMPERATURE = "SET_COLOR_TEMPERATURE"


class SmartThingsTiming(str, Enum):
    BEFORE_SPEECH = "BEFORE_SPEECH"
    AFTER_SPEECH = "AFTER_SPEECH"


class SmartThingsParameters(BaseModel):
    on: bool | None = None
    brightness: int | None = None
    hue: int | None = None
    saturation: int | None = None
    temperatureKelvin: int | None = None

    @model_serializer
    def serialize(self) -> dict:
        return {k: v for k, v in self.__dict__.items() if v is not None}


class SmartThingsCommand(BaseModel):
    action: SmartThingsAction
    parameters: SmartThingsParameters


class SmartThingsCommandEntry(BaseModel):
    timing: SmartThingsTiming
    command: SmartThingsCommand


class SmartThingsDeviceContext(BaseModel):
    deviceId: int
    label: str | None = None
    roomName: str | None = None
    deviceType: str | None = None
    isDefault: bool | None = None


class SmartThingsContext(BaseModel):
    available: bool = False
    dev_light_option: bool = False
    devices: list[SmartThingsDeviceContext] = Field(default_factory=list)


class BedtimeContext(BaseModel):
    configured: bool = False
    time: str | None = None
    is_after_bedtime: bool = False
    minutes_until_bedtime: int | None = None


class ChatSessionPayload(BaseModel):
    chat_session_id: int
    requested_timer_minutes: int
    actual_duration_seconds: int | None = None
    started_at: datetime
    ended_at: datetime | None = None
    is_active: bool


class ChatDevelopmentLevelPayload(BaseModel):
    report_id: int
    development_level_id: int
    development_level_snapshot: int
    sentence_completeness_pct: float
    context_understanding_score: float
    mlu_score: float
    development_summary: str
    period_start_date: date
    period_end_date: date


class ChatProfilePayload(BaseModel):
    profile_id: int
    name: str
    birth_date: date
    gender: Gender
    development_level: ChatDevelopmentLevelPayload | None = None


class ChatPersonalityPayload(BaseModel):
    personality_id: int
    personality_name: str


class ChatCharacterPayload(BaseModel):
    character_id: int
    character_name: str | None = None
    object_name: str | None = None
    personality: ChatPersonalityPayload
    speaking_style: str | None = None
    voice_type: str | None = None
    last_chat_at: datetime | None = None
    last_timer_minutes: int | None = None


class ChatHiddenPromptPayload(BaseModel):
    hidden_prompt_id: int
    prompt: str


class ChatSessionInitRequest(BaseModel):
    session: ChatSessionPayload
    profile: ChatProfilePayload
    character: ChatCharacterPayload
    hidden_prompts: list[ChatHiddenPromptPayload] = Field(default_factory=list)


class ChatSessionInitResponse(BaseModel):
    status: int
    message: str
    data: None = None


class ChatSessionFinalizeRequest(BaseModel):
    session: ChatSessionPayload


class ChatSessionFinalizeData(BaseModel):
    chat_session_id: int
    conversation_summary: str | None = None


class ChatSessionFinalizeResponse(BaseModel):
    status: int
    message: str
    data: ChatSessionFinalizeData


class ChatSessionContext(BaseModel):
    profile: ChatProfilePayload
    character: ChatCharacterPayload
    hidden_prompts: list[ChatHiddenPromptPayload] = Field(default_factory=list)


class StoredChatSession(BaseModel):
    chat_session_id: int
    character_id: int
    is_active: bool
    requested_timer_minutes: int
    actual_duration_seconds: int | None = None
    started_at: datetime
    ended_at: datetime | None = None
    conversation_summary: str | None = None


class StoredChatMessage(BaseModel):
    chat_message_id: int
    chat_session_id: int
    sender_type: SenderType
    content: str
    response_latency_ms: int | None = None
    created_at: datetime
    is_interrupted: bool = False
    similarity_score: float | None = None


class ChatGenerationMetrics(BaseModel):
    latency_ms: int
    prompt_tokens: int
    completion_tokens: int
    model: str


class ChatGenerationResult(BaseModel):
    text: str
    emotion: Emotion
    animation: Animation
    smart_things_commands: list[SmartThingsCommandEntry] = Field(default_factory=list)
    metrics: ChatGenerationMetrics


class ChatMessageProcessUserData(BaseModel):
    text: str


class ChatMessageProcessTtsData(BaseModel):
    content_type: str
    encoding: str
    sample_rate_hertz: int
    base64: str


class ChatMessageProcessAiData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    text: str
    display_text: str | None = Field(default=None, alias="displayText")
    tts_text: str | None = Field(default=None, alias="ttsText")
    emotion: Emotion
    animation: Animation
    tts: ChatMessageProcessTtsData
    smart_things_commands: list[SmartThingsCommandEntry] = Field(default_factory=list)


class ChatMessageProcessMetrics(BaseModel):
    llm_latency_ms: int
    prompt_tokens: int
    completion_tokens: int
    tts_latency_ms: int
    model: str
    tts_model: str


class ChatMessageProcessData(BaseModel):
    persist: bool = True
    user: ChatMessageProcessUserData | None = None
    response: ChatMessageProcessAiData
    metrics: ChatMessageProcessMetrics


class ChatMessageProcessResponse(BaseModel):
    status: int
    message: str
    data: ChatMessageProcessData


class ChatPromptMessage(BaseModel):
    sender_type: SenderType
    content: str
    created_at: datetime
    similarity_score: float | None = None


class ChatPromptRecentSession(BaseModel):
    conversation_summary: str | None = None
    actual_duration_seconds: int | None = None
    started_at: datetime
    ended_at: datetime | None = None


class ChatPromptContext(BaseModel):
    current_time: datetime
    remaining_time_seconds: int
    profile: ChatProfilePayload
    character: ChatCharacterPayload
    hidden_prompts: list[ChatHiddenPromptPayload] = Field(default_factory=list)
    current_session_recent_messages: list[ChatPromptMessage] = Field(default_factory=list)
    retrieved_relevant_messages: list[ChatPromptMessage] = Field(default_factory=list)
    recent_chat_sessions: list[ChatPromptRecentSession] = Field(default_factory=list)
    smart_things_context: SmartThingsContext | None = None
    bedtime_context: BedtimeContext | None = None
    user_text: str

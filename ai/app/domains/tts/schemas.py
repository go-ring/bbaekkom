from pydantic import BaseModel, ConfigDict, Field


class TtsSynthesizeRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    text: str
    voice_type: str | None = Field(default=None, alias="voiceType")
    chat_session_id: int | None = Field(default=None, alias="chatSessionId")


class TtsAudioResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    content_type: str = Field(alias="contentType")
    encoding: str
    sample_rate_hertz: int = Field(alias="sampleRateHertz")
    base64: str


class TtsSynthesizeData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    model: str
    voice_type: str = Field(alias="voiceType")
    voice_name: str = Field(alias="voiceName")
    audio: TtsAudioResponse


class TtsSynthesizeResponse(BaseModel):
    status: int
    message: str
    data: TtsSynthesizeData

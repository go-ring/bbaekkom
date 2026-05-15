from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings


AI_ROOT = Path(__file__).resolve().parents[2]
PROJECT_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    # API Keys: .env 파일의 GMS_KEY 값을 자동으로 읽어옵니다.
    gms_key: str = ""
    gms_base_url: str = "https://gms.ssafy.io/gmsapi/api.openai.com/v1"
    gms_model: str = "gpt-4o"
    gms_gemini_base_url: str = "https://gms.ssafy.io/gmsapi/generativelanguage.googleapis.com/v1beta/models"
    qwen3_asr_model: str = "Qwen/Qwen3-ASR-1.7B"
    qwen3_asr_require_cuda: bool = False
    qwen3_asr_language: str = "Korean"
    qwen3_asr_context: str = (
        "한국어 아이 음성입니다. "
        "들리는 소리를 자연스러운 한국어 문장으로 정확히 받아쓰세요."
        "비슷하게 들리더라도 문맥상 자연스러운 한국어 표현을 우선하세요. "
    )
    
    qwen_model_pool_size: int = Field(default=2, ge=1)
    qwen_max_concurrency: int = Field(default=2, ge=1)
    llm_max_concurrency: int = Field(default=32, ge=1)
    tts_max_concurrency: int = Field(default=12, ge=1)
    character_persona_max_concurrency: int = Field(default=16, ge=1)
    character_image_max_concurrency: int = Field(default=6, ge=1)
    external_api_thread_pool_size: int = Field(default=24, ge=1)
    tts_thread_pool_size: int = Field(default=12, ge=1)
    local_inference_thread_pool_size: int = Field(default=4, ge=1)
    cpu_io_thread_pool_size: int = Field(default=6, ge=1)

    google_cloud_project: str = ""
    google_cloud_region: str = "global"
    google_service_account_base64: str = ""
    cloud_tts_model: str = "gemini-3.1-flash-tts-preview"
    cloud_tts_language_code: str = "ko-KR"
    cloud_tts_default_voice_name: str = "Kore"
    cloud_tts_audio_encoding: str = "MP3"
    cloud_tts_audio_content_type: str = "audio/mpeg"
    cloud_tts_sample_rate_hertz: int = 24000
    vision_detector_sam_model: str = "sam_b.pt"
    vision_detector_device: str = ""
    vision_detector_image_size: int = Field(default=1024, ge=320, le=2048)
    vision_detector_max_image_bytes: int = Field(default=5 * 1024 * 1024, gt=0)
    vision_detector_max_candidates: int = Field(default=1, ge=1, le=5)
    vision_detector_include_mask_image: bool = False

    # Character generator post-processing.
    # keep_intermediate_files=True leaves generated images, masks, face parts, and metadata on disk for QA/debugging.
    vision_generator_background_removal_enabled: bool = True
    vision_generator_birefnet_model: str = "ZhengPeng7/BiRefNet"
    vision_generator_birefnet_device: str = ""
    vision_generator_birefnet_image_size: int = Field(default=1024, ge=512, le=2048)
    vision_generator_keep_intermediate_files: bool = False

    # Database Settings
    ai_postgres_host: str
    ai_postgres_port: int
    ai_postgres_user: str
    ai_postgres_password: str
    ai_postgres_db: str

    # Redis Settings
    redis_host: str
    redis_port: int

    preload_conversation_models_on_startup: bool = True
    preload_fail_fast: bool = True

    project_name: str = "Bbaekkom AI Server"

    class Config:
        env_file = (
            str(PROJECT_ROOT / ".env"),
            str(AI_ROOT / ".env"),
        )
        extra = "ignore"

settings = Settings()

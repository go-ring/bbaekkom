import logging
from dataclasses import dataclass

from app.core.config import settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class TtsVoiceProfile:
    voice_type: str
    voice_name: str
    style_prompt: str


DEFAULT_VOICE_TYPE = "warm_friendly_tone"

VOICE_CONSISTENCY_GUIDE = (
    "Keep the delivery natural, steady, and close to the described tone across requests. "
)

VOICE_PROFILES: dict[str, TtsVoiceProfile] = {
    "warm_friendly_tone": TtsVoiceProfile(
        voice_type="warm_friendly_tone",
        voice_name="Kore",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a warm, friendly adult voice. Keep the delivery gentle, clear, and child-safe."
        ),
    ),
    "bright_playful_tone": TtsVoiceProfile(
        voice_type="bright_playful_tone",
        voice_name="Aoede",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a bright, playful tone. Keep energy high but controlled."
        ),
    ),
    "soft_careful_tone": TtsVoiceProfile(
        voice_type="soft_careful_tone",
        voice_name="Leda",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a soft, careful tone. Keep the delivery comforting and steady."
        ),
    ),
    "calm_reassuring_tone": TtsVoiceProfile(
        voice_type="calm_reassuring_tone",
        voice_name="Callirrhoe",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a calm, reassuring tone. Keep the pace steady and gentle."
        ),
    ),
    "curious_lively_tone": TtsVoiceProfile(
        voice_type="curious_lively_tone",
        voice_name="Puck",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a curious, lively tone. Use expressive rhythm without exaggeration."
        ),
    ),
    "confident_clear_tone": TtsVoiceProfile(
        voice_type="confident_clear_tone",
        voice_name="Charon",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a confident, clear voice. Keep it friendly and avoid harsh or overly serious delivery."
        ),
    ),
    "gentle_sleepy_tone": TtsVoiceProfile(
        voice_type="gentle_sleepy_tone",
        voice_name="Laomedeia",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a gentle, sleepy tone. Keep it slow, cozy, and stable."
        ),
    ),
    "tiny_shy_tone": TtsVoiceProfile(
        voice_type="tiny_shy_tone",
        voice_name="Despina",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a small, shy tone. Keep it light, gentle, and stable."
        ),
    ),
    "cheerful_helper_tone": TtsVoiceProfile(
        voice_type="cheerful_helper_tone",
        voice_name="Zephyr",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a cheerful helper voice. Keep it friendly, clear, and consistently upbeat."
        ),
    ),
    "brave_adventurous_tone": TtsVoiceProfile(
        voice_type="brave_adventurous_tone",
        voice_name="Orus",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a brave, adventurous tone. Keep it encouraging without becoming loud."
        ),
    ),
    "wise_storyteller_tone": TtsVoiceProfile(
        voice_type="wise_storyteller_tone",
        voice_name="Schedar",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a warm storyteller tone. Keep it calm and easy to follow."
        ),
    ),
    "silly_bouncy_tone": TtsVoiceProfile(
        voice_type="silly_bouncy_tone",
        voice_name="Algieba",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a lightly silly, bouncy tone. Keep it playful but do not exaggerate."
        ),
    ),
    "neat_robotic_tone": TtsVoiceProfile(
        voice_type="neat_robotic_tone",
        voice_name="Alnilam",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a neat, slightly robotic tone. Keep it friendly and clean."
        ),
    ),
    "mysterious_soft_tone": TtsVoiceProfile(
        voice_type="mysterious_soft_tone",
        voice_name="Autonoe",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a soft, lightly mysterious tone. Keep it gentle and avoid dramatic changes."
        ),
    ),
    "proud_big_tone": TtsVoiceProfile(
        voice_type="proud_big_tone",
        voice_name="Fenrir",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a proud, big tone. Keep it friendly and stable without becoming too forceful."
        ),
    ),
    "quiet_observer_tone": TtsVoiceProfile(
        voice_type="quiet_observer_tone",
        voice_name="Umbriel",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a quiet, thoughtful tone. Keep it careful and consistent."
        ),
    ),
}


def resolve_voice_profile(voice_type: str | None) -> TtsVoiceProfile:
    requested_voice_type = voice_type.strip() if voice_type else ""
    if not requested_voice_type:
        return VOICE_PROFILES[DEFAULT_VOICE_TYPE]

    profile = VOICE_PROFILES.get(requested_voice_type)
    if profile:
        return profile

    fallback_profile = VOICE_PROFILES[DEFAULT_VOICE_TYPE]
    logger.warning(
        "Unknown TTS voiceType fallback - requestedVoiceType=%s fallbackVoiceType=%s fallbackVoiceName=%s configuredDefaultVoiceName=%s",
        requested_voice_type,
        fallback_profile.voice_type,
        fallback_profile.voice_name,
        settings.cloud_tts_default_voice_name,
    )
    return fallback_profile

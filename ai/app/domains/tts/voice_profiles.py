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
    "Use the same speaker identity, pitch range, and vocal character consistently "
    "across requests. Do not switch to a different-sounding speaker even when the "
    "sentence is emotional. "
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
            + "Speak in Korean with a bright, playful voice. Keep energy high but keep the same pitch and speaker character."
        ),
    ),
    "soft_careful_tone": TtsVoiceProfile(
        voice_type="soft_careful_tone",
        voice_name="Leda",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a soft, careful voice. Keep the tone comforting without becoming a different, deeper voice."
        ),
    ),
    "calm_reassuring_tone": TtsVoiceProfile(
        voice_type="calm_reassuring_tone",
        voice_name="Callirrhoe",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a calm, reassuring voice. Keep pace steady and preserve the same speaker color."
        ),
    ),
    "curious_lively_tone": TtsVoiceProfile(
        voice_type="curious_lively_tone",
        voice_name="Puck",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a curious, lively voice. Use expressive rhythm without changing the base voice."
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
            + "Speak in Korean with a gentle, sleepy voice. Keep it slow and cozy without lowering into another speaker identity."
        ),
    ),
    "tiny_shy_tone": TtsVoiceProfile(
        voice_type="tiny_shy_tone",
        voice_name="Despina",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a small, shy voice. Keep the voice light and gentle with a stable pitch range."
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
            + "Speak in Korean with a brave, adventurous voice. Keep it encouraging without becoming loud or unfamiliar."
        ),
    ),
    "wise_storyteller_tone": TtsVoiceProfile(
        voice_type="wise_storyteller_tone",
        voice_name="Schedar",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a warm storyteller voice. Keep it calm, easy to follow, and consistently the same speaker."
        ),
    ),
    "silly_bouncy_tone": TtsVoiceProfile(
        voice_type="silly_bouncy_tone",
        voice_name="Algieba",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a lightly silly, bouncy voice. Keep energy playful but do not exaggerate pitch or change speaker identity."
        ),
    ),
    "neat_robotic_tone": TtsVoiceProfile(
        voice_type="neat_robotic_tone",
        voice_name="Alnilam",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a neat, slightly robotic voice. Keep it friendly and preserve the same clean vocal character."
        ),
    ),
    "mysterious_soft_tone": TtsVoiceProfile(
        voice_type="mysterious_soft_tone",
        voice_name="Autonoe",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a soft, lightly mysterious voice. Keep it gentle and avoid dramatic changes in pitch or timbre."
        ),
    ),
    "proud_big_tone": TtsVoiceProfile(
        voice_type="proud_big_tone",
        voice_name="Fenrir",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a proud, big voice. Keep it friendly and stable without becoming too deep or forceful."
        ),
    ),
    "quiet_observer_tone": TtsVoiceProfile(
        voice_type="quiet_observer_tone",
        voice_name="Umbriel",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "Speak in Korean with a quiet, thoughtful voice. Keep it careful and consistent without fading into another voice."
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

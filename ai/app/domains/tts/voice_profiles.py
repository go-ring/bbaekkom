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
    "Read the Korean text naturally and clearly. Keep this delivery profile steady: "
)

VOICE_PROFILES: dict[str, TtsVoiceProfile] = {
    "warm_friendly_tone": TtsVoiceProfile(
        voice_type="warm_friendly_tone",
        voice_name="Kore",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium pitch, medium-slow pace, gentle tone, smooth rhythm."
        ),
    ),
    "bright_playful_tone": TtsVoiceProfile(
        voice_type="bright_playful_tone",
        voice_name="Aoede",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-high pitch, medium-fast pace, bright tone, light rhythm."
        ),
    ),
    "soft_careful_tone": TtsVoiceProfile(
        voice_type="soft_careful_tone",
        voice_name="Leda",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium pitch, slow pace, soft tone, careful rhythm."
        ),
    ),
    "calm_reassuring_tone": TtsVoiceProfile(
        voice_type="calm_reassuring_tone",
        voice_name="Callirrhoe",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-low pitch, slow pace, calm tone, steady rhythm."
        ),
    ),
    "curious_lively_tone": TtsVoiceProfile(
        voice_type="curious_lively_tone",
        voice_name="Puck",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-high pitch, medium-fast pace, lively tone, varied rhythm."
        ),
    ),
    "confident_clear_tone": TtsVoiceProfile(
        voice_type="confident_clear_tone",
        voice_name="Charon",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-low pitch, medium pace, clear tone, firm rhythm."
        ),
    ),
    "gentle_sleepy_tone": TtsVoiceProfile(
        voice_type="gentle_sleepy_tone",
        voice_name="Laomedeia",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "low-medium pitch, slow pace, gentle tone, relaxed rhythm."
        ),
    ),
    "tiny_shy_tone": TtsVoiceProfile(
        voice_type="tiny_shy_tone",
        voice_name="Despina",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "high-soft pitch, slow pace, light tone, small rhythm."
        ),
    ),
    "cheerful_helper_tone": TtsVoiceProfile(
        voice_type="cheerful_helper_tone",
        voice_name="Zephyr",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-high pitch, medium pace, cheerful tone, clear rhythm."
        ),
    ),
    "brave_adventurous_tone": TtsVoiceProfile(
        voice_type="brave_adventurous_tone",
        voice_name="Orus",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-low pitch, medium pace, bold tone, energetic rhythm."
        ),
    ),
    "wise_storyteller_tone": TtsVoiceProfile(
        voice_type="wise_storyteller_tone",
        voice_name="Schedar",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-low pitch, medium-slow pace, warm tone, narrative rhythm."
        ),
    ),
    "silly_bouncy_tone": TtsVoiceProfile(
        voice_type="silly_bouncy_tone",
        voice_name="Algieba",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-high pitch, medium-fast pace, light tone, bouncy rhythm."
        ),
    ),
    "neat_robotic_tone": TtsVoiceProfile(
        voice_type="neat_robotic_tone",
        voice_name="Alnilam",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium pitch, even pace, clean tone, precise rhythm."
        ),
    ),
    "mysterious_soft_tone": TtsVoiceProfile(
        voice_type="mysterious_soft_tone",
        voice_name="Autonoe",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-low pitch, slow pace, soft tone, smooth rhythm."
        ),
    ),
    "proud_big_tone": TtsVoiceProfile(
        voice_type="proud_big_tone",
        voice_name="Fenrir",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "low-medium pitch, medium pace, full tone, strong rhythm."
        ),
    ),
    "quiet_observer_tone": TtsVoiceProfile(
        voice_type="quiet_observer_tone",
        voice_name="Umbriel",
        style_prompt=(
            VOICE_CONSISTENCY_GUIDE
            + "medium-low pitch, slow pace, quiet tone, measured rhythm."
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

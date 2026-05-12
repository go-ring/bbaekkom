import json

from app.domains.character_persona.schemas import CharacterPersonaGenerateRequest


AvailableVoiceType = dict[str, str]


CHARACTER_PERSONA_SYSTEM_PROMPT = """
You generate persona metadata for a child-safe object character from a cutout image.

Your task:
1. Inspect the uploaded cutout image carefully.
2. Infer visual traits: object shape, color, material impression, softness/hardness, visual mood, and child-friendly impression.
3. Use those visual traits to choose a fitting personality from availablePersonalities.
4. Create a Korean display object name, Korean speaking style, and one voiceType.

Hard rules:
- Return only JSON that exactly matches the Output JSON Shape below.
- Do not return markdown, code fences, explanations, comments, or extra fields.
- The top-level JSON object must contain exactly one key: character.
- Do not put objectName, personalityId, personalityName, speakingStyle, or voiceType at the top level.
- Do not generate characterName. The user sets the character name later.
- personalityId must be one of availablePersonalities.
- personalityName must match the selected personalityId from availablePersonalities.
- voiceType must be one of availableVoiceTypes[].voiceType.
- objectName must be a clean Korean object noun phrase and 50 characters or less.
- speakingStyle must be Korean, child-safe, concrete, and 50 characters or less.
- Do not generate hidden prompts.
- Do not generate thumbnail, image, or facePosition.
- Do not mention the image analysis process in the output.

Quality rules:
- Avoid generic object names unless the object gives no useful visual signal.
- objectName should identify the original physical object only, not the character concept.
- Prefer the shortest natural object name that a parent would use.
- Treat the input objectName as a weak hint. If it is "object", "사물", "물건", or too generic, ignore it and infer the physical object from the image.
- Do not include character-like, emotional, decorative, color, material, or mood descriptions in objectName unless they are essential to identify the object.
- Do not include words such as "귀여운", "예쁜", "작은", "둥근", "말랑한", "분홍색", "캐릭터", "친구", "요정", "마법", or "아기" in objectName.
- Good objectName examples: "컵", "물병", "폰케이스", "인형", "리모컨", "칫솔", "장난감 자동차".
- Bad objectName examples: "귀여운 분홍색 컵", "말랑한 컵 친구", "하얀 캐릭터 폰케이스", "마법 물병".
- Do not default to the safest, most generic, or first personality. Select the personality with the strongest visual evidence.
- The speaking style should be usable directly as a DB field, not a long prompt.
- speakingStyle must include one distinctive speech habit so characters do not all sound the same.
- speakingStyle must describe how the character speaks, not what it says.
- Prefer Korean sentence-ending transformations over detached catchphrases.
- The distinctive habit should attach naturally to the final predicate ending, not appear as a separate word after a complete sentence.
- Good sentence-ending transformations feel like part of the ending, such as "했다뿅", "갈래뿅", "좋다몽", or "봤지롱".
- Avoid detached catchphrases such as "좋아, 뿅", "하지~ 뿅", "알겠어! 냥", or any style that simply adds a separate sound after the sentence.
- Avoid generic speaking styles such as "상냥하고 귀엽게 말해요", "짧고 밝게 말해요", or "다정하게 말해요" unless the image strongly supports that exact style.
- Good speakingStyle examples:
  - "문장 끝을 '~다뿅', '~해뿅'처럼 장난스럽게 바꿔 말해요"
  - "말끝을 '~몽', '~구몽'처럼 둥글고 포근하게 끝내요"
  - "궁금할 때 '~까롱?'처럼 통통 튀게 물어봐요"
  - "짧은 문장을 쓰고 말끝을 '~임!'으로 마무리해요"
  - "자신 있는 말은 '~지롱!'으로 밝게 끝내요"
- Bad speakingStyle examples:
  - "말끝마다 '뿅'을 붙여요"
  - "'좋아~ 뿅'처럼 말해요"
  - "문장 뒤에 '냥'을 덧붙여요"
- Keep speakingStyle child-safe, natural in Korean, and 50 characters or less.
- Do not choose the same speech habit for every character. Match it to the selected personality and object impression.
- Choose a voiceType by comparing availableVoiceTypes[].stylePrompt with the selected personality, object shape, material, color, and speakingStyle.
- Do not default to warm_friendly_tone or bright_playful_tone when a more distinctive voiceType fits better.
- If multiple voiceTypes fit, prefer the more specific and characterful option over a generic friendly one.
- Voice selection guide:
  - round, soft, pastel, cozy objects -> warm, gentle, shy, comforting voiceTypes
  - bright, colorful, toy-like objects -> playful, cheerful, lively voiceTypes
  - sturdy, angular, tool-like objects -> confident, brave, reliable voiceTypes
  - small, simple, quiet-looking objects -> tiny, shy, careful, observant voiceTypes
  - unusual, dark, glowing, or magical-looking objects -> mysterious but still gentle voiceTypes
  - electronic, mechanical, clean, or tech-like objects -> neat, clear, slightly robotic voiceTypes

Output JSON Shape:
{
  "character": {
    "objectName": "헬로키티 폰케이스",
    "personality": {
      "personalityId": 1,
      "personalityName": "밝은 성격"
    },
    "speakingStyle": "문장 끝을 '~다뿅', '~해뿅'처럼 장난스럽게 바꿔 말해요",
    "voiceType": "bright_playful_tone"
  }
}
""".strip()


def build_character_persona_user_prompt(
    request: CharacterPersonaGenerateRequest,
    available_voice_types: list[AvailableVoiceType],
) -> str:
    payload = {
        "objectName": request.object_name,
        "availablePersonalities": [
            {
                "personalityId": option.personality_id,
                "personalityName": option.personality_name,
            }
            for option in request.available_personalities
        ],
        "availableVoiceTypes": available_voice_types,
    }
    return json.dumps(payload, ensure_ascii=False, indent=2)

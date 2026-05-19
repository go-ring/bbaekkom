package com.samulnori.bbaekkom.domain.character.dto.response;

import com.samulnori.bbaekkom.domain.character.entity.Personality;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class CharacterPersonalityResponse {

    private final Long personalityId;
    private final String personalityName;
    private final String personalityDisplayName;

    public static CharacterPersonalityResponse from(Personality personality) {
        return CharacterPersonalityResponse.builder()
                .personalityId(personality.getId())
                .personalityName(personality.getPersonalityName())
                .personalityDisplayName(resolveDisplayName(personality.getPersonalityName()))
                .build();
    }

    private static String resolveDisplayName(String personalityName) {
        return switch (personalityName) {
            case "prickly" -> "까칠이";
            case "shy" -> "소심이";
            case "cheerful" -> "기쁨이";
            default -> personalityName;
        };
    }
}

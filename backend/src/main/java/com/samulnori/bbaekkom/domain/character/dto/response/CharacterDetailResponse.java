package com.samulnori.bbaekkom.domain.character.dto.response;

import com.samulnori.bbaekkom.domain.character.entity.Character;
import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

@Getter
@Builder
public class CharacterDetailResponse {
    private final Long characterId;
    private final Long personalityId;
    private final CharacterPersonalityResponse personality;
    private final String characterName;
    private final String objectName;
    private final String speakingStyle;
    private final String characterImageUrl;
    private final String thumbnailImageUrl;
    private final LocalDateTime lastChatAt;
    private final Integer lastTimerMinutes;
    private final LocalDateTime createdAt;
    private final LocalDateTime updatedAt;

    public static CharacterDetailResponse from(Character character) {
        return CharacterDetailResponse.builder()
                .characterId(character.getId())
                .personalityId(character.getPersonality().getId())
                .personality(CharacterPersonalityResponse.from(character.getPersonality()))
                .characterName(character.getCharacterName())
                .objectName(character.getObjectName())
                .speakingStyle(character.getSpeakingStyle())
                .characterImageUrl(character.getCharacterImageUrl())
                .thumbnailImageUrl(character.getThumbnailImageUrl())
                .lastChatAt(character.getLastChatAt())
                .lastTimerMinutes(character.getLastTimerMinutes())
                .createdAt(character.getCreatedAt())
                .updatedAt(character.getUpdatedAt())
                .build();
    }
}

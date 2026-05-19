package com.samulnori.bbaekkom.domain.chat.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.AccessLevel;

@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatCreateRequest {

    @NotNull
    @Positive
    private Long characterId;

    @NotNull
    @Positive
    private Integer requestedTimerMinutes;

    @Builder
    private ChatCreateRequest(Long characterId, Integer requestedTimerMinutes) {
        this.characterId = characterId;
        this.requestedTimerMinutes = requestedTimerMinutes;
    }
}

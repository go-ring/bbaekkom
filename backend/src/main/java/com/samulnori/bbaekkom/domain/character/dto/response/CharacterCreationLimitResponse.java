package com.samulnori.bbaekkom.domain.character.dto.response;

import java.time.OffsetDateTime;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class CharacterCreationLimitResponse {

    private final int dailyLimit;
    private final long usedCount;
    private final long remainingCount;
    private final boolean canCreate;
    private final OffsetDateTime resetAt;

    public static CharacterCreationLimitResponse of(int dailyLimit, long usedCount, OffsetDateTime resetAt) {
        long remainingCount = Math.max(dailyLimit - usedCount, 0);

        return CharacterCreationLimitResponse.builder()
                .dailyLimit(dailyLimit)
                .usedCount(usedCount)
                .remainingCount(remainingCount)
                .canCreate(remainingCount > 0)
                .resetAt(resetAt)
                .build();
    }
}

package com.samulnori.bbaekkom.domain.chat.client.dto.request;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.samulnori.bbaekkom.common.enums.Gender;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public class ChatAiSessionInitRequest {

    private final Session session;
    private final Profile profile;
    private final Character character;
    private final List<HiddenPrompt> hiddenPrompts;

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class Session {
        private final Long chatSessionId;
        private final Integer requestedTimerMinutes;
        private final Integer actualDurationSeconds;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
        private final LocalDateTime startedAt;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
        private final LocalDateTime endedAt;
        private final Boolean isActive;
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class Profile {
        private final Long profileId;
        private final String name;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
        private final LocalDate birthDate;
        private final Gender gender;
        private final DevelopmentLevel developmentLevel;
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class DevelopmentLevel {
        private final Long reportId;
        private final Long developmentLevelId;
        private final Integer developmentLevelSnapshot;
        private final BigDecimal sentenceCompletenessPct;
        private final BigDecimal contextUnderstandingScore;
        private final BigDecimal mluScore;
        private final String developmentSummary;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
        private final LocalDate periodStartDate;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
        private final LocalDate periodEndDate;
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class Character {
        private final Long characterId;
        private final String characterName;
        private final String objectName;
        private final Personality personality;
        private final String speakingStyle;
        private final String voiceType;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
        private final LocalDateTime lastChatAt;
        private final Integer lastTimerMinutes;
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class Personality {
        private final Long personalityId;
        private final String personalityName;
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class HiddenPrompt {
        private final Long hiddenPromptId;
        private final String prompt;
    }
}

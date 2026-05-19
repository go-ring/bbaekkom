package com.samulnori.bbaekkom.domain.report.client.dto.request;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.samulnori.bbaekkom.common.enums.Gender;
import com.samulnori.bbaekkom.common.enums.SenderType;
import com.samulnori.bbaekkom.domain.chat.entity.ChatMessage;
import com.samulnori.bbaekkom.domain.chat.entity.ChatSession;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public class ReportAiGenerateRequest {

    private final Long profileId;
    private final String name;
    @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd")
    private final LocalDate birthDate;
    private final Gender gender;
    private final Integer developmentLevel;
    private final List<ChatHistory> chatHistory;

    public static ReportAiGenerateRequest from(Profile profile, List<ChatHistory> chatHistory) {
        return ReportAiGenerateRequest.builder()
                .profileId(profile.getId())
                .name(profile.getName())
                .birthDate(profile.getBirthDate())
                .gender(profile.getGender())
                .developmentLevel(profile.getDevelopmentLevel())
                .chatHistory(chatHistory)
                .build();
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class ChatHistory {
        private final CharacterInfo characterInfo;
        private final Long chatSessionId;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
        private final LocalDateTime startAt;
        @JsonFormat(shape = JsonFormat.Shape.STRING, pattern = "yyyy-MM-dd'T'HH:mm:ss")
        private final LocalDateTime endAt;
        private final List<Message> messages;

        public static ChatHistory from(
                ChatSession chatSession,
                List<ChatMessage> messages,
                List<String> hiddenPrompts) {
            return ChatHistory.builder()
                    .characterInfo(CharacterInfo.from(chatSession, hiddenPrompts))
                    .chatSessionId(chatSession.getId())
                    .startAt(chatSession.getStartedAt())
                    .endAt(chatSession.getEndedAt())
                    .messages(messages.stream()
                            .map(Message::from)
                            .toList())
                    .build();
        }
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class CharacterInfo {
        private final Long characterId;
        private final String personalityName;
        private final List<String> hiddenPrompt;

        public static CharacterInfo from(ChatSession chatSession, List<String> hiddenPrompts) {
            return CharacterInfo.builder()
                    .characterId(chatSession.getCharacter().getId())
                    .personalityName(chatSession.getCharacter().getPersonality().getPersonalityName())
                    .hiddenPrompt(hiddenPrompts)
                    .build();
        }
    }

    @Getter
    @Builder
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public static class Message {
        private final Long chatMessageId;
        private final SenderType senderType;
        private final String content;

        public static Message from(ChatMessage chatMessage) {
            return Message.builder()
                    .chatMessageId(chatMessage.getId())
                    .senderType(chatMessage.getSenderType())
                    .content(chatMessage.getContent())
                    .build();
        }
    }
}

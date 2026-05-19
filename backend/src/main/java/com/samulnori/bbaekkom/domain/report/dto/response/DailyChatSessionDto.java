package com.samulnori.bbaekkom.domain.report.dto.response;

import com.samulnori.bbaekkom.domain.chat.entity.ChatSession;
import java.time.LocalDateTime;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class DailyChatSessionDto {
    private final String chatSessionId;
    private final Long characterId;
    private final String characterName;
    private final String characterImageUrl;
    private final String thumbnailImageUrl;
    private final LocalDateTime startedAt;
    private final LocalDateTime endedAt;
    private final String conversationSummary;

    public static DailyChatSessionDto from(ChatSession chatSession, String encodedChatSessionId) {
        return DailyChatSessionDto.builder()
                .chatSessionId(encodedChatSessionId)
                .characterId(chatSession.getCharacter().getId())
                .characterName(chatSession.getCharacter().getCharacterName())
                .characterImageUrl(chatSession.getCharacter().getCharacterImageUrl())
                .thumbnailImageUrl(chatSession.getCharacter().getThumbnailImageUrl())
                .startedAt(chatSession.getStartedAt())
                .endedAt(chatSession.getEndedAt())
                .conversationSummary(chatSession.getConversationSummary())
                .build();
    }
}

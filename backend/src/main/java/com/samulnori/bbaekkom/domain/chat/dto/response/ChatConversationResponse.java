package com.samulnori.bbaekkom.domain.chat.dto.response;

import com.samulnori.bbaekkom.common.enums.ChatConversationEventType;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiAssistantMessageResponse;
import com.samulnori.bbaekkom.domain.chat.entity.ChatMessage;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatConversationResponse {

    private final ChatConversationEventType type;
    private final String chatSessionId;
    private final ChatConversationUserResponse user;
    private final ChatConversationSystemResponse system;

    public static ChatConversationResponse from(
            String encodedSessionId,
            ChatMessage userMessage,
            ChatMessage systemMessage,
            ChatConversationSystemExtraResponse systemExtra) {

        return ChatConversationResponse.builder()
                .type(ChatConversationEventType.AI_MESSAGE_COMPLETED)
                .chatSessionId(encodedSessionId)
                .user(ChatConversationUserResponse.from(userMessage))
                .system(ChatConversationSystemResponse.from(systemMessage, systemExtra))
                .build();
    }

    public static ChatConversationResponse transientFrom(
            String encodedSessionId,
            ChatAiAssistantMessageResponse system,
            ChatConversationSystemExtraResponse systemExtra) {

        return ChatConversationResponse.builder()
                .type(ChatConversationEventType.AI_MESSAGE_TRANSIENT)
                .chatSessionId(encodedSessionId)
                .user(null)
                .system(ChatConversationSystemResponse.transientFrom(system, systemExtra))
                .build();
    }
}

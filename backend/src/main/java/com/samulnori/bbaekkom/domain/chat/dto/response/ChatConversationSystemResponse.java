package com.samulnori.bbaekkom.domain.chat.dto.response;

import com.samulnori.bbaekkom.common.enums.SenderType;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiAssistantMessageResponse;
import com.samulnori.bbaekkom.domain.chat.entity.ChatMessage;
import java.time.LocalDateTime;
import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatConversationSystemResponse {

    private final Long messageId;
    private final SenderType senderType;
    private final String content;
    private final boolean isInterrupted;
    private final LocalDateTime createdAt;
    private final String displayText;
    private final String ttsText;
    private final String emotion;
    private final String animation;
    private final ChatConversationTtsResponse tts;
    private final List<ChatConversationSmartThingsCommandResponse> smartThingsCommands;

    public static ChatConversationSystemResponse from(
            ChatMessage systemMessage,
            ChatConversationSystemExtraResponse systemExtra) {

        return ChatConversationSystemResponse.builder()
                .messageId(systemMessage.getId())
                .senderType(systemMessage.getSenderType())
                .content(systemMessage.getContent())
                .isInterrupted(systemMessage.getIsInterrupted())
                .createdAt(systemMessage.getCreatedAt())
                .displayText(systemExtra.getDisplayText())
                .ttsText(systemExtra.getTtsText())
                .emotion(systemExtra.getEmotion())
                .animation(systemExtra.getAnimation())
                .tts(systemExtra.getTts())
                .smartThingsCommands(systemExtra.getSmartThingsCommands())
                .build();
    }

    public static ChatConversationSystemResponse transientFrom(
            ChatAiAssistantMessageResponse system,
            ChatConversationSystemExtraResponse systemExtra) {

        return ChatConversationSystemResponse.builder()
                .messageId(null)
                .senderType(SenderType.SYSTEM)
                .content(system.getText())
                .isInterrupted(false)
                .createdAt(LocalDateTime.now())
                .displayText(systemExtra.getDisplayText())
                .ttsText(systemExtra.getTtsText())
                .emotion(systemExtra.getEmotion())
                .animation(systemExtra.getAnimation())
                .tts(systemExtra.getTts())
                .smartThingsCommands(systemExtra.getSmartThingsCommands())
                .build();
    }
}

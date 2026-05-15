package com.samulnori.bbaekkom.domain.chat.dto.response;

import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatConversationSystemExtraResponse {

    private final String displayText;
    private final String ttsText;
    private final String emotion;
    private final String animation;
    private final ChatConversationTtsResponse tts;
    private final List<ChatConversationSmartThingsCommandResponse> smartThingsCommands;
}

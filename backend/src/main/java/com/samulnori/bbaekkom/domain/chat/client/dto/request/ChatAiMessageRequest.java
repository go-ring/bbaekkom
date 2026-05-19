package com.samulnori.bbaekkom.domain.chat.client.dto.request;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatAiMessageRequest {

    private final byte[] fileContent;
    private final String fileName;
    private final String contentType;
    private final ChatAiSmartThingsContextRequest smartThings;
    private final ChatAiBedtimeContextRequest bedtime;
}

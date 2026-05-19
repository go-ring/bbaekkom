package com.samulnori.bbaekkom.domain.chat.client.dto.response;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@JsonIgnoreProperties(ignoreUnknown = true)
@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatAiMessageResponse {

    private Boolean persist;
    private ChatAiUserMessageResponse user;
    private ChatAiAssistantMessageResponse response;
    private ChatAiMessageMetricsResponse metrics;

    public boolean shouldPersist() {
        return persist == null || persist;
    }
}

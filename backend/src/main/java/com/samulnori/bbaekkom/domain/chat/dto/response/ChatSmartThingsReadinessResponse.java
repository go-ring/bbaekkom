package com.samulnori.bbaekkom.domain.chat.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatSmartThingsReadinessResponse {

    private final boolean connected;
    private final boolean defaultLightConfigured;
    private final boolean commandAvailable;
}

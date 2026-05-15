package com.samulnori.bbaekkom.domain.smartthings.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class SmartThingsCommandResponse {

    private Long commandLogId;
    private Long deviceId;
    private String commandType;
    private boolean accepted;
}

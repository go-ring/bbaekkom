package com.samulnori.bbaekkom.domain.chat.client.dto.response;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.samulnori.bbaekkom.domain.smartthings.dto.request.SmartThingsCommandExecuteRequest.Command;
import com.samulnori.bbaekkom.common.enums.SmartThingsCommandTiming;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@JsonIgnoreProperties(ignoreUnknown = true)
@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatAiSmartThingsCommandResponse {

    private SmartThingsCommandTiming timing;
    private Command command;
}

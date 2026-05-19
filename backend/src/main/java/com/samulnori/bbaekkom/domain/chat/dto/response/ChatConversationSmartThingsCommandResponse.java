package com.samulnori.bbaekkom.domain.chat.dto.response;

import com.samulnori.bbaekkom.domain.smartthings.dto.request.SmartThingsCommandExecuteRequest.Command;
import com.samulnori.bbaekkom.common.enums.SmartThingsCommandTiming;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatConversationSmartThingsCommandResponse {

    private final SmartThingsCommandTiming timing;
    private final Command command;
}

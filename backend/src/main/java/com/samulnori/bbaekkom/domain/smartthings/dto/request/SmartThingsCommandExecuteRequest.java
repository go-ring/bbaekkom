package com.samulnori.bbaekkom.domain.smartthings.dto.request;

import com.samulnori.bbaekkom.common.enums.SmartThingsCommandAction;
import com.samulnori.bbaekkom.common.enums.SmartThingsCommandTiming;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.Map;
import lombok.Getter;

@Getter
public class SmartThingsCommandExecuteRequest {

    @NotNull
    private SmartThingsCommandTiming timing;

    @NotNull
    @Valid
    private Command command;

    @Getter
    public static class Command {

        @NotNull
        private SmartThingsCommandAction action;

        private Map<String, Object> parameters;
    }
}

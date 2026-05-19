package com.samulnori.bbaekkom.domain.smartthings.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Getter;

@Getter
public class SmartThingsOAuthCallbackRequest {

    @NotBlank
    private String code;
}

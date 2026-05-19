package com.samulnori.bbaekkom.domain.smartthings.dto.response;

import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class SmartThingsAuthorizationUrlResponse {

    private String authorizationUrl;
}

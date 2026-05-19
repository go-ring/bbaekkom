package com.samulnori.bbaekkom.domain.smartthings.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Getter
@Setter
@ConfigurationProperties(prefix = "smartthings")
public class SmartThingsProperties {

    private String apiBaseUrl;
    private String authBaseUrl;
    private String tokenUrl;
    private String clientId;
    private String clientSecret;
    private String redirectUri;
    private String appRedirectUri;
    private String tokenSecret;
    private int connectTimeoutMs;
    private int responseTimeoutMs;
}

package com.samulnori.bbaekkom.domain.smartthings.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.domain.smartthings.config.SmartThingsProperties;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientResponseException;

@Component
@Slf4j
public class SmartThingsHttpClient implements SmartThingsClient {

    private static final String GRANT_TYPE = "grant_type";
    private static final String CLIENT_ID = "client_id";
    private static final String REDIRECT_URI = "redirect_uri";
    private static final String CODE = "code";
    private static final String REFRESH_TOKEN = "refresh_token";
    private static final String AUTHORIZATION_CODE = "authorization_code";
    private static final String REFRESH_TOKEN_GRANT = "refresh_token";

    private final WebClient smartThingsWebClient;
    private final WebClient smartThingsTokenWebClient;
    private final SmartThingsProperties properties;

    public SmartThingsHttpClient(
            @Qualifier("smartThingsWebClient") WebClient smartThingsWebClient,
            @Qualifier("smartThingsTokenWebClient") WebClient smartThingsTokenWebClient,
            SmartThingsProperties properties) {
        this.smartThingsWebClient = smartThingsWebClient;
        this.smartThingsTokenWebClient = smartThingsTokenWebClient;
        this.properties = properties;
    }

    @Override
    public TokenResponse exchangeCode(String code) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add(GRANT_TYPE, AUTHORIZATION_CODE);
        form.add(CLIENT_ID, properties.getClientId());
        form.add(REDIRECT_URI, properties.getRedirectUri());
        form.add(CODE, code);
        return requestToken(form);
    }

    @Override
    public TokenResponse refresh(String refreshToken) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add(GRANT_TYPE, REFRESH_TOKEN_GRANT);
        form.add(CLIENT_ID, properties.getClientId());
        form.add(REFRESH_TOKEN, refreshToken);
        return requestToken(form);
    }

    @Override
    public DeviceListResponse getDevices(String accessToken) {
        return smartThingsWebClient.get()
                .uri("/v1/devices")
                .header(HttpHeaders.AUTHORIZATION, bearer(accessToken))
                .retrieve()
                .bodyToMono(DeviceListResponse.class)
                .onErrorMap(this::mapError)
                .block();
    }

    @Override
    public JsonNode getDeviceStatus(String accessToken, String deviceId) {
        return smartThingsWebClient.get()
                .uri("/v1/devices/{deviceId}/status", deviceId)
                .header(HttpHeaders.AUTHORIZATION, bearer(accessToken))
                .retrieve()
                .bodyToMono(JsonNode.class)
                .onErrorMap(this::mapError)
                .block();
    }

    @Override
    public int executeCommand(String accessToken, String deviceId, List<Map<String, Object>> commands) {
        return smartThingsWebClient.post()
                .uri("/v1/devices/{deviceId}/commands", deviceId)
                .header(HttpHeaders.AUTHORIZATION, bearer(accessToken))
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(Map.of("commands", commands))
                .exchangeToMono(response -> response.releaseBody().thenReturn(response.statusCode().value()))
                .onErrorMap(this::mapError)
                .block();
    }

    private TokenResponse requestToken(MultiValueMap<String, String> form) {
        return smartThingsTokenWebClient
                .post()
                .uri(properties.getTokenUrl())
                .headers(headers -> headers.setBasicAuth(properties.getClientId(), properties.getClientSecret()))
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(BodyInserters.fromFormData(form))
                .retrieve()
                .bodyToMono(TokenResponse.class)
                .onErrorMap(this::mapError)
                .block();
    }

    private String bearer(String accessToken) {
        return "Bearer " + accessToken;
    }

    private Throwable mapError(Throwable throwable) {
        if (throwable instanceof BbaekkomException) {
            return throwable;
        }
        if (throwable instanceof WebClientResponseException e) {
            log.warn("SmartThings API request failed. status={}, body={}",
                    e.getStatusCode().value(),
                    e.getResponseBodyAsString());
            if (e.getStatusCode().is4xxClientError()) {
                return new BbaekkomException(ErrorCode.SMARTTHINGS_API_REQUEST_FAILED);
            }
        }
        return new BbaekkomException(ErrorCode.SMARTTHINGS_API_CONNECTION_FAILED);
    }
}

package com.samulnori.bbaekkom.domain.smartthings.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.List;
import java.util.Map;

public interface SmartThingsClient {

    TokenResponse exchangeCode(String code);

    TokenResponse refresh(String refreshToken);

    DeviceListResponse getDevices(String accessToken);

    JsonNode getDeviceStatus(String accessToken, String deviceId);

    int executeCommand(String accessToken, String deviceId, List<Map<String, Object>> commands);

    @JsonIgnoreProperties(ignoreUnknown = true)
    record TokenResponse(
            @JsonProperty("access_token")
            String accessToken,
            @JsonProperty("refresh_token")
            String refreshToken,
            @JsonProperty("expires_in")
            Integer expiresIn,
            String scope,
            @JsonProperty("token_type")
            String tokenType
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record DeviceListResponse(List<DeviceResponse> items) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record DeviceResponse(
            String deviceId,
            String label,
            String name,
            String roomName,
            List<ComponentResponse> components
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record ComponentResponse(String id, List<CapabilityResponse> capabilities) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record CapabilityResponse(String id, Integer version) {
    }
}

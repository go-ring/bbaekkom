package com.samulnori.bbaekkom.domain.chat.client.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatAiSmartThingsContextRequest {

    private final boolean available;
    @JsonProperty("dev_light_option")
    private final boolean devLightOption;
    private final List<Device> devices;

    @Getter
    @Builder
    public static class Device {

        private final Long deviceId;
        private final String label;
        private final String roomName;
        private final String deviceType;
        private final Boolean isDefault;
    }
}

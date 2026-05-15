package com.samulnori.bbaekkom.domain.smartthings.dto.response;

import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsDevice;
import java.time.LocalDateTime;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class SmartThingsDeviceResponse {

    private Long id;
    private String externalDeviceId;
    private String label;
    private String roomName;
    private String deviceType;
    private String capabilities;
    private Boolean isDefault;
    private LocalDateTime lastSyncedAt;

    public static SmartThingsDeviceResponse from(SmartThingsDevice device) {
        return SmartThingsDeviceResponse.builder()
                .id(device.getId())
                .externalDeviceId(device.getExternalDeviceId())
                .label(device.getLabel())
                .roomName(device.getRoomName())
                .deviceType(device.getDeviceType())
                .capabilities(device.getCapabilities())
                .isDefault(device.getIsDefault())
                .lastSyncedAt(device.getLastSyncedAt())
                .build();
    }
}

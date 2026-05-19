package com.samulnori.bbaekkom.domain.smartthings.dto.response;

import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsConnection;
import java.time.LocalDateTime;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class SmartThingsConnectionResponse {

    private boolean connected;
    private String scope;
    private LocalDateTime connectedAt;
    private LocalDateTime accessTokenExpiresAt;

    public static SmartThingsConnectionResponse connected(SmartThingsConnection connection) {
        return SmartThingsConnectionResponse.builder()
                .connected(true)
                .scope(connection.getScope())
                .connectedAt(connection.getConnectedAt())
                .accessTokenExpiresAt(connection.getAccessTokenExpiresAt())
                .build();
    }

    public static SmartThingsConnectionResponse disconnected() {
        return SmartThingsConnectionResponse.builder()
                .connected(false)
                .build();
    }
}

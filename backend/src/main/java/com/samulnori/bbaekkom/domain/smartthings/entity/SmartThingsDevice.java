package com.samulnori.bbaekkom.domain.smartthings.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "smartthings_devices")
public class SmartThingsDevice {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "smartthings_device_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "smartthings_connection_id", nullable = false)
    private SmartThingsConnection connection;

    @Column(name = "external_device_id", nullable = false, length = 100)
    private String externalDeviceId;

    @Column(name = "label", nullable = false, length = 255)
    private String label;

    @Column(name = "room_name", length = 255)
    private String roomName;

    @Column(name = "device_type", nullable = false, length = 50)
    private String deviceType;

    @Column(name = "capabilities", nullable = false, columnDefinition = "json")
    private String capabilities;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive;

    @Column(name = "is_default", nullable = false)
    private Boolean isDefault;

    @Column(name = "last_synced_at", nullable = false)
    private LocalDateTime lastSyncedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public static SmartThingsDevice create(SmartThingsConnection connection, String externalDeviceId, String label,
                                           String roomName, String deviceType, String capabilities) {
        SmartThingsDevice device = new SmartThingsDevice();
        device.connection = connection;
        device.externalDeviceId = externalDeviceId;
        device.createdAt = LocalDateTime.now();
        device.update(label, roomName, deviceType, capabilities);
        return device;
    }

    public void update(String label, String roomName, String deviceType, String capabilities) {
        this.label = label;
        this.roomName = roomName;
        this.deviceType = deviceType;
        this.capabilities = capabilities;
        this.isActive = true;
        if (this.isDefault == null) {
            this.isDefault = false;
        }
        this.lastSyncedAt = LocalDateTime.now();
        this.updatedAt = LocalDateTime.now();
    }

    public void deactivate() {
        this.isActive = false;
        this.isDefault = false;
        this.updatedAt = LocalDateTime.now();
    }

    public void selectAsDefault() {
        this.isDefault = true;
        this.updatedAt = LocalDateTime.now();
    }

    public void unselectAsDefault() {
        this.isDefault = false;
        this.updatedAt = LocalDateTime.now();
    }
}

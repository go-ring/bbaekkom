package com.samulnori.bbaekkom.domain.smartthings.entity;

import com.samulnori.bbaekkom.domain.user.entity.User;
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
@Table(name = "smartthings_command_logs")
public class SmartThingsCommandLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "smartthings_command_log_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "smartthings_device_id", nullable = false)
    private SmartThingsDevice device;

    @Column(name = "command_type", nullable = false, length = 50)
    private String commandType;

    @Column(name = "request_payload", nullable = false, columnDefinition = "json")
    private String requestPayload;

    @Column(name = "is_success", nullable = false)
    private Boolean isSuccess;

    @Column(name = "status_code")
    private Integer statusCode;

    @Column(name = "error_message", length = 1000)
    private String errorMessage;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public static SmartThingsCommandLog create(User user, SmartThingsDevice device, String commandType,
                                               String requestPayload, boolean success, Integer statusCode,
                                               String errorMessage) {
        SmartThingsCommandLog log = new SmartThingsCommandLog();
        log.user = user;
        log.device = device;
        log.commandType = commandType;
        log.requestPayload = requestPayload;
        log.isSuccess = success;
        log.statusCode = statusCode;
        log.errorMessage = errorMessage;
        log.createdAt = LocalDateTime.now();
        return log;
    }
}

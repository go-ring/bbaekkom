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
@Table(name = "smartthings_connections")
public class SmartThingsConnection {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "smartthings_connection_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "access_token_encrypted", nullable = false, length = 2048)
    private String accessTokenEncrypted;

    @Column(name = "refresh_token_encrypted", length = 2048)
    private String refreshTokenEncrypted;

    @Column(name = "scope", length = 1000)
    private String scope;

    @Column(name = "access_token_expires_at")
    private LocalDateTime accessTokenExpiresAt;

    @Column(name = "connected_at", nullable = false, updatable = false)
    private LocalDateTime connectedAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public static SmartThingsConnection create(User user, String accessTokenEncrypted, String refreshTokenEncrypted,
                                               String scope, LocalDateTime accessTokenExpiresAt) {
        SmartThingsConnection connection = new SmartThingsConnection();
        connection.user = user;
        connection.connectedAt = LocalDateTime.now();
        connection.updateTokens(accessTokenEncrypted, refreshTokenEncrypted, scope, accessTokenExpiresAt);
        return connection;
    }

    public void updateTokens(String accessTokenEncrypted, String refreshTokenEncrypted, String scope,
                             LocalDateTime accessTokenExpiresAt) {
        this.accessTokenEncrypted = accessTokenEncrypted;
        if (refreshTokenEncrypted != null) {
            this.refreshTokenEncrypted = refreshTokenEncrypted;
        }
        this.scope = scope;
        this.accessTokenExpiresAt = accessTokenExpiresAt;
        this.updatedAt = LocalDateTime.now();
    }
}

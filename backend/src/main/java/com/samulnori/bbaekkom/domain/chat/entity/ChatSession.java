package com.samulnori.bbaekkom.domain.chat.entity;

import com.samulnori.bbaekkom.domain.character.entity.Character;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.LocalDateTime;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "chat_sessions")
public class ChatSession {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "chat_session_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "character_id", nullable = false)
    @OnDelete(action = OnDeleteAction.CASCADE)
    private Character character;

    @Column(name = "is_active", nullable = false)
    private Boolean isActive;

    @Column(name = "requested_timer_minutes", nullable = false, columnDefinition = "int unsigned")
    private Integer requestedTimerMinutes;

    @Column(name = "actual_duration_seconds", columnDefinition = "int unsigned")
    private Integer actualDurationSeconds;

    @Column(name = "started_at", nullable = false, updatable = false)
    private LocalDateTime startedAt;

    @Column(name = "ended_at")
    private LocalDateTime endedAt;

    @Column(name = "conversation_summary", columnDefinition = "text")
    private String conversationSummary;

    @Builder
    private ChatSession(Character character, Integer requestedTimerMinutes) {
        this.character = character;
        this.requestedTimerMinutes = requestedTimerMinutes;
        this.isActive = true;
        this.startedAt = LocalDateTime.now();
    }

    /**
     * 대화 세션 생성 팩토리 메서드.
     *
     * @param character              대화할 캐릭터 엔티티
     * @param requestedTimerMinutes  사용자가 설정한 대화 시간 (분)
     * @return 새로 생성된 ChatSession 엔티티
     */
    public static ChatSession create(Character character, int requestedTimerMinutes) {
        return ChatSession.builder()
                .character(character)
                .requestedTimerMinutes(requestedTimerMinutes)
                .build();
    }

    public void end() {
        closeAt(LocalDateTime.now());
    }

    public void closeAt(LocalDateTime endedAt) {
        this.isActive = false;
        this.endedAt = endedAt;
        this.actualDurationSeconds = (int) Math.max(0, Duration.between(startedAt, endedAt).getSeconds());
    }

    public void closeAtTimerExpiration() {
        closeAt(getTimerExpiresAt());
    }

    public boolean isTimerExpired(LocalDateTime now) {
        return !now.isBefore(getTimerExpiresAt());
    }

    private LocalDateTime getTimerExpiresAt() {
        return startedAt.plusMinutes(requestedTimerMinutes);
    }

    public void updateConversationSummary(String conversationSummary) {
        this.conversationSummary = conversationSummary;
    }
}

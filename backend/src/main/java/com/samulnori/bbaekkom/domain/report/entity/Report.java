package com.samulnori.bbaekkom.domain.report.entity;

import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "reports")
public class Report {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "report_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "profile_id", nullable = false)
    private Profile profile;

    @Column(name = "period_start_date", nullable = false)
    private LocalDate periodStartDate;

    @Column(name = "period_end_date", nullable = false)
    private LocalDate periodEndDate;

    @Column(name = "total_chat_sessions", nullable = false, columnDefinition = "int unsigned")
    private Integer totalChatSessions;

    @Column(name = "total_chat_duration_seconds", nullable = false, columnDefinition = "int unsigned")
    private Integer totalChatDurationSeconds;

    @Column(name = "days_after_birth", nullable = false, columnDefinition = "int unsigned")
    private Integer daysAfterBirth;

    @Column(name = "development_level_snapshot", columnDefinition = "tinyint unsigned", nullable = false)
    private Integer developmentLevelSnapshot;

    @Column(name = "total_words_spoken", nullable = false, columnDefinition = "int unsigned")
    private Integer totalWordsSpoken;

    @Column(name = "development_summary", columnDefinition = "text", nullable = false)
    private String developmentSummary;

    @Column(name = "parenting_recommendation_summary", columnDefinition = "text", nullable = false)
    private String parentingRecommendationSummary;

    @Column(name = "emotion_summary", columnDefinition = "text", nullable = false)
    private String emotionSummary;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    public static Report create(
            Profile profile,
            LocalDate periodStartDate,
            LocalDate periodEndDate,
            Integer totalChatSessions,
            Integer totalChatDurationSeconds,
            Integer totalWordsSpoken,
            String parentingRecommendationSummary,
            String emotionSummary,
            String developmentSummary) {
        Report report = new Report();
        report.profile = profile;
        report.periodStartDate = periodStartDate;
        report.periodEndDate = periodEndDate;
        report.totalChatSessions = totalChatSessions;
        report.totalChatDurationSeconds = totalChatDurationSeconds;
        report.daysAfterBirth = (int) ChronoUnit.DAYS.between(profile.getBirthDate(), periodEndDate);
        report.developmentLevelSnapshot = profile.getDevelopmentLevel();
        report.totalWordsSpoken = totalWordsSpoken;
        report.parentingRecommendationSummary = parentingRecommendationSummary;
        report.emotionSummary = emotionSummary;
        report.developmentSummary = developmentSummary;
        report.createdAt = LocalDateTime.now();
        return report;
    }
}

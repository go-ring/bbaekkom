package com.samulnori.bbaekkom.domain.report.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "report_development_levels")
public class ReportDevelopmentLevel {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "development_level_id", columnDefinition = "bigint unsigned")
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "report_id", nullable = false, unique = true)
    private Report report;

    @Column(name = "sentence_completeness_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal sentenceCompletenessPct;

    @Column(name = "context_understanding_score", nullable = false, precision = 5, scale = 2)
    private BigDecimal contextUnderstandingScore;

    @Column(name = "mlu_score", nullable = false, precision = 4, scale = 2)
    private BigDecimal mluScore;

    @Column(name = "mlu_peer_avg_score", nullable = false, precision = 4, scale = 2)
    private BigDecimal mluPeerAvgScore;

    public static ReportDevelopmentLevel create(
            Report report,
            BigDecimal sentenceCompletenessPct,
            BigDecimal contextUnderstandingScore,
            BigDecimal mluScore,
            BigDecimal mluPeerAvgScore) {
        ReportDevelopmentLevel reportDevelopmentLevel = new ReportDevelopmentLevel();
        reportDevelopmentLevel.report = report;
        reportDevelopmentLevel.sentenceCompletenessPct = normalizeOneDecimal(sentenceCompletenessPct);
        reportDevelopmentLevel.contextUnderstandingScore = normalizeOneDecimal(contextUnderstandingScore);
        reportDevelopmentLevel.mluScore = normalizeOneDecimal(mluScore);
        reportDevelopmentLevel.mluPeerAvgScore = normalizeOneDecimal(mluPeerAvgScore != null ? mluPeerAvgScore : BigDecimal.ZERO);
        return reportDevelopmentLevel;
    }

    private static BigDecimal normalizeOneDecimal(BigDecimal value) {
        if (value == null) {
            return null;
        }
        return value.setScale(1, RoundingMode.HALF_UP);
    }
}

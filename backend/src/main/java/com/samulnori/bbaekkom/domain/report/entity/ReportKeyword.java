package com.samulnori.bbaekkom.domain.report.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "report_keywords")
public class ReportKeyword {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "report_keyword_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "report_id", nullable = false)
    private Report report;

    @Column(nullable = false, length = 50)
    private String keyword;

    @Column(nullable = false, columnDefinition = "int unsigned")
    private Integer frequency;

    public static ReportKeyword create(Report report, String keyword, Integer frequency) {
        ReportKeyword reportKeyword = new ReportKeyword();
        reportKeyword.report = report;
        reportKeyword.keyword = keyword;
        reportKeyword.frequency = frequency;
        return reportKeyword;
    }
}

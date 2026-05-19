package com.samulnori.bbaekkom.domain.report.dto.response;

import com.samulnori.bbaekkom.domain.report.entity.Report;
import java.time.LocalDate;
import java.time.LocalDateTime;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class WeeklyReportDto {
    private final Long reportId;
    private final LocalDate periodStartDate;
    private final LocalDate periodEndDate;
    private final Integer totalChatSessions;
    private final Integer totalChatDurationSeconds;
    private final LocalDateTime createdAt;

    public static WeeklyReportDto from(Report report) {
        return WeeklyReportDto.builder()
                .reportId(report.getId())
                .periodStartDate(report.getPeriodStartDate())
                .periodEndDate(report.getPeriodEndDate())
                .totalChatSessions(report.getTotalChatSessions())
                .totalChatDurationSeconds(report.getTotalChatDurationSeconds())
                .createdAt(report.getCreatedAt())
                .build();
    }
}

package com.samulnori.bbaekkom.domain.report.dto.response;

import java.time.LocalDate;
import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class DailyReportListResponse {
    private final LocalDate date;
    private final List<DailyChatSessionDto> dailyReports;
    private final WeeklyReportDto weeklyReport;

    public static DailyReportListResponse from(
            LocalDate date,
            List<DailyChatSessionDto> dailyReports,
            WeeklyReportDto weeklyReport) {
        return DailyReportListResponse.builder()
                .date(date)
                .dailyReports(dailyReports)
                .weeklyReport(weeklyReport)
                .build();
    }
}

package com.samulnori.bbaekkom.domain.report.dto.response;

import java.util.List;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class MonthlyReportResponse {
    private final int year;
    private final int month;
    private final List<DailyReportDto> days;

    public static MonthlyReportResponse from(int year, int month, List<DailyReportDto> days) {
        return MonthlyReportResponse.builder()
                .year(year)
                .month(month)
                .days(days)
                .build();
    }
}

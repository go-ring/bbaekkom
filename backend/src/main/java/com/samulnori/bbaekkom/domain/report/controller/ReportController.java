package com.samulnori.bbaekkom.domain.report.controller;

import com.samulnori.bbaekkom.common.dto.ApiResponse;
import com.samulnori.bbaekkom.domain.report.dto.response.DailyReportListResponse;
import com.samulnori.bbaekkom.domain.report.dto.response.MonthlyReportResponse;
import com.samulnori.bbaekkom.domain.report.dto.response.WeeklyReportDetailResponse;
import com.samulnori.bbaekkom.domain.report.service.ReportService;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/profiles/{profile_id}/reports")
@Validated
public class ReportController {

    private final ReportService reportService;

    @GetMapping
    public ResponseEntity<ApiResponse<MonthlyReportResponse>> getMonthlyReportStatus(
            @AuthenticationPrincipal Long userId,
            @PathVariable("profile_id") Long profileId,
            @RequestParam(name = "year", required = false) Integer year,
            @RequestParam(name = "month", required = false) Integer month) {

        MonthlyReportResponse response = reportService.getMonthlyReportStatus(userId, profileId, year, month);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "월 별 리포트 생성 여부 조회 성공",
                        response));
    }

    @GetMapping("/daily")
    public ResponseEntity<ApiResponse<DailyReportListResponse>> getDailyReportList(
            @AuthenticationPrincipal Long userId,
            @PathVariable("profile_id") Long profileId,
            @RequestParam(name = "date") LocalDate date) {

        DailyReportListResponse response = reportService.getDailyReportList(userId, profileId, date);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "일 별 리포트 목록 조회 성공",
                        response));
    }

    @GetMapping("/{report_id}")
    public ResponseEntity<ApiResponse<WeeklyReportDetailResponse>> getWeeklyReportDetail(
            @AuthenticationPrincipal Long userId,
            @PathVariable("profile_id") Long profileId,
            @PathVariable("report_id") Long reportId) {

        WeeklyReportDetailResponse response = reportService.getWeeklyReportDetail(userId, profileId, reportId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "주간 리포트 상세 조회 성공",
                        response));
    }

}

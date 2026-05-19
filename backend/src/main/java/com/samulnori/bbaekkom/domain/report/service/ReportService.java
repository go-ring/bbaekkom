package com.samulnori.bbaekkom.domain.report.service;

import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.common.util.SqidsUtils;
import com.samulnori.bbaekkom.domain.chat.entity.ChatSession;
import com.samulnori.bbaekkom.domain.chat.repository.ChatSessionRepository;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import com.samulnori.bbaekkom.domain.report.dto.response.DailyChatSessionDto;
import com.samulnori.bbaekkom.domain.report.dto.response.DailyReportDto;
import com.samulnori.bbaekkom.domain.report.dto.response.DailyReportListResponse;
import com.samulnori.bbaekkom.domain.report.dto.response.MonthlyReportResponse;
import com.samulnori.bbaekkom.domain.report.dto.response.WeeklyReportDetailResponse;
import com.samulnori.bbaekkom.domain.report.dto.response.WeeklyReportDto;
import com.samulnori.bbaekkom.domain.report.entity.Report;
import com.samulnori.bbaekkom.domain.report.repository.ReportDevelopmentLevelRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportEmotionRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportGuideRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportKeywordRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportRepository;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReportService {

    private final ReportRepository reportRepository;
    private final ChatSessionRepository chatSessionRepository;
    private final ReportKeywordRepository reportKeywordRepository;
    private final ReportGuideRepository reportGuideRepository;
    private final ReportEmotionRepository reportEmotionRepository;
    private final ReportDevelopmentLevelRepository reportDevelopmentLevelRepository;
    private final OwnershipValidator ownershipValidator;
    private final SqidsUtils sqidsUtils;

    public MonthlyReportResponse getMonthlyReportStatus(Long userId, Long profileId, Integer year, Integer month) {
        ownershipValidator.validateProfileOwner(profileId, userId);

        LocalDate now = LocalDate.now();
        int targetYear = year != null ? year : now.getYear();
        int targetMonth = month != null ? month : now.getMonthValue();

        if (targetMonth < 1 || targetMonth > 12) {
            throw new BbaekkomException(ErrorCode.INVALID_INPUT_VALUE);
        }

        YearMonth yearMonth = YearMonth.of(targetYear, targetMonth);
        LocalDate startDate = yearMonth.atDay(1);
        LocalDate endDate = yearMonth.atEndOfMonth();

        List<ChatSession> chatSessions = chatSessionRepository.findReportableSessionsByProfileIdAndDateRange(
                profileId,
                startDate.atStartOfDay(),
                endDate.plusDays(1).atStartOfDay());

        List<Report> reports = reportRepository.findByProfileIdAndCreatedAtRange(
                profileId,
                startDate.atStartOfDay(),
                endDate.plusDays(1).atStartOfDay());

        Map<LocalDate, List<ChatSession>> sessionsByDate = chatSessions.stream()
                .collect(Collectors.groupingBy(chatSession -> chatSession.getStartedAt().toLocalDate()));

        List<DailyReportDto> days = new ArrayList<>();
        for (int i = 1; i <= yearMonth.lengthOfMonth(); i++) {
            LocalDate date = yearMonth.atDay(i);
            List<ChatSession> dailySessions = sessionsByDate.getOrDefault(date, Collections.emptyList());

            days.add(DailyReportDto.from(
                    date,
                    dailySessions.stream()
                            .map(chatSession -> sqidsUtils.encode(chatSession.getId()))
                            .toList(),
                    findWeeklyReportIdByCreatedDate(reports, date)));
        }

        return MonthlyReportResponse.from(targetYear, targetMonth, days);
    }

    public DailyReportListResponse getDailyReportList(Long userId, Long profileId, LocalDate date) {
        ownershipValidator.validateProfileOwner(profileId, userId);

        LocalDateTime startDate = date.atStartOfDay();
        LocalDateTime endDate = date.plusDays(1).atStartOfDay();

        List<ChatSession> chatSessions = chatSessionRepository.findReportableSessionsByProfileIdAndDateRange(
                profileId,
                startDate,
                endDate);

        List<DailyChatSessionDto> dailyReports = chatSessions.stream()
                .map(chatSession -> DailyChatSessionDto.from(
                        chatSession,
                        sqidsUtils.encode(chatSession.getId())))
                .toList();

        List<Report> reports = reportRepository.findByProfileIdAndCreatedAtRange(profileId, startDate, endDate);
        WeeklyReportDto weeklyReport = reports.isEmpty() ? null : WeeklyReportDto.from(reports.get(0));

        return DailyReportListResponse.from(date, dailyReports, weeklyReport);
    }

    public WeeklyReportDetailResponse getWeeklyReportDetail(Long userId, Long profileId, Long reportId) {
        ownershipValidator.validateProfileOwner(profileId, userId);

        Report report = reportRepository.findByIdWithProfile(reportId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.REPORT_NOT_FOUND));

        if (!report.getProfile().getId().equals(profileId)) {
            throw new BbaekkomException(ErrorCode.FORBIDDEN);
        }

        Profile profile = report.getProfile();
        return WeeklyReportDetailResponse.from(
                profile,
                report,
                reportKeywordRepository.findByReportIdOrderByFrequencyDesc(reportId),
                reportGuideRepository.findByReportId(reportId),
                reportEmotionRepository.findByReportIdWithEmotion(reportId),
                reportDevelopmentLevelRepository.findByReportId(reportId).orElse(null));
    }

    private Long findWeeklyReportIdByCreatedDate(List<Report> reports, LocalDate date) {
        return reports.stream()
                .filter(report -> report.getCreatedAt().toLocalDate().equals(date))
                .map(Report::getId)
                .findFirst()
                .orElse(null);
    }
}

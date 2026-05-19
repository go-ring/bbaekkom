package com.samulnori.bbaekkom.domain.report.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.samulnori.bbaekkom.common.enums.Gender;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import com.samulnori.bbaekkom.domain.report.entity.Emotion;
import com.samulnori.bbaekkom.domain.report.entity.Report;
import com.samulnori.bbaekkom.domain.report.entity.ReportDevelopmentLevel;
import com.samulnori.bbaekkom.domain.report.entity.ReportEmotion;
import com.samulnori.bbaekkom.domain.report.entity.ReportGuide;
import com.samulnori.bbaekkom.domain.report.entity.ReportKeyword;
import com.samulnori.bbaekkom.domain.report.repository.EmotionRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportDevelopmentLevelRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportEmotionRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportGuideRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportKeywordRepository;
import com.samulnori.bbaekkom.domain.report.repository.ReportRepository;
import com.samulnori.bbaekkom.domain.user.entity.User;
import java.lang.reflect.Constructor;
import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class DefaultWeeklyReportCreateServiceTest {

    @Mock
    private ReportRepository reportRepository;
    @Mock
    private ReportKeywordRepository reportKeywordRepository;
    @Mock
    private ReportGuideRepository reportGuideRepository;
    @Mock
    private ReportEmotionRepository reportEmotionRepository;
    @Mock
    private ReportDevelopmentLevelRepository reportDevelopmentLevelRepository;
    @Mock
    private EmotionRepository emotionRepository;

    @InjectMocks
    private DefaultWeeklyReportCreateService defaultWeeklyReportCreateService;

    private Profile mondayProfile;

    @BeforeEach
    void setUp() throws Exception {
        mondayProfile = buildProfile(
                10L,
                LocalDate.of(2022, 4, 12),
                LocalDateTime.of(2026, 5, 11, 9, 30));
    }

    @Test
    void createInitialWeeklyReport_savesEveryDetailNeededForWeeklyReport() throws Exception {
        when(reportRepository.existsByProfileIdAndPeriodStartDateAndPeriodEndDate(
                eq(10L),
                eq(LocalDate.of(2026, 5, 3)),
                eq(LocalDate.of(2026, 5, 11))))
                .thenReturn(false);
        when(reportRepository.save(any(Report.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        when(emotionRepository.findAllByEmotionNameIn(anyCollection()))
                .thenReturn(List.of(
                        emotion("CURIOSITY"),
                        emotion("CONFUSION"),
                        emotion("CALMNESS")));

        defaultWeeklyReportCreateService.createInitialWeeklyReport(mondayProfile);

        ArgumentCaptor<Report> reportCaptor = ArgumentCaptor.forClass(Report.class);
        verify(reportRepository).save(reportCaptor.capture());
        Report savedReport = reportCaptor.getValue();

        assertThat(savedReport.getPeriodStartDate()).isEqualTo(LocalDate.of(2026, 5, 3));
        assertThat(savedReport.getPeriodEndDate()).isEqualTo(LocalDate.of(2026, 5, 11));
        assertThat(savedReport.getTotalChatSessions()).isPositive();
        assertThat(savedReport.getTotalChatDurationSeconds()).isPositive();
        assertThat(savedReport.getTotalWordsSpoken()).isPositive();
        assertThat(savedReport.getParentingRecommendationSummary().split("\n")).hasSize(3);
        assertThat(savedReport.getEmotionSummary().split("\n")).hasSize(3);
        assertThat(savedReport.getDevelopmentSummary().split("\n")).hasSize(3);

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ReportKeyword>> keywordCaptor = ArgumentCaptor.forClass((Class) List.class);
        verify(reportKeywordRepository).saveAll(keywordCaptor.capture());
        List<ReportKeyword> keywords = keywordCaptor.getValue();
        assertThat(keywords).hasSize(10);
        assertThat(keywords).isSortedAccordingTo((left, right) -> Integer.compare(
                right.getFrequency(),
                left.getFrequency()));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ReportGuide>> guideCaptor = ArgumentCaptor.forClass((Class) List.class);
        verify(reportGuideRepository).saveAll(guideCaptor.capture());
        List<ReportGuide> guides = guideCaptor.getValue();
        assertThat(guides).hasSize(2);
        assertThat(guides).allSatisfy(guide -> {
            assertThat(guide.getContent().getObservation().split("\n")).hasSize(2);
            assertThat(guide.getContent().getGuides()).hasSize(2);
            assertThat(guide.getContent().getGuides()).allSatisfy(item -> {
                assertThat(item.getStep()).isBetween(1, 2);
                assertThat(item.getAction()).isNotBlank();
                assertThat(item.getDetails()).hasSize(4);
            });
        });

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<ReportEmotion>> emotionCaptor = ArgumentCaptor.forClass((Class) List.class);
        verify(reportEmotionRepository).saveAll(emotionCaptor.capture());
        List<ReportEmotion> emotions = emotionCaptor.getValue();
        assertThat(emotions).hasSize(3);
        assertThat(emotions.stream()
                .map(ReportEmotion::getScore)
                .reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("1.00");

        ArgumentCaptor<ReportDevelopmentLevel> developmentCaptor =
                ArgumentCaptor.forClass(ReportDevelopmentLevel.class);
        verify(reportDevelopmentLevelRepository).save(developmentCaptor.capture());
        ReportDevelopmentLevel developmentLevel = developmentCaptor.getValue();
        assertThat(developmentLevel.getSentenceCompletenessPct()).isBetween(
                new BigDecimal("79.0"),
                new BigDecimal("80.5"));
        assertThat(developmentLevel.getContextUnderstandingScore()).isBetween(
                new BigDecimal("76.0"),
                new BigDecimal("77.5"));
        assertThat(developmentLevel.getMluScore()).isBetween(
                new BigDecimal("4.3"),
                new BigDecimal("4.5"));
        assertThat(developmentLevel.getMluPeerAvgScore()).isBetween(
                new BigDecimal("4.4"),
                new BigDecimal("4.5"));
    }

    @Test
    void createInitialWeeklyReport_skipsWhenSamePeriodAlreadyExists() {
        when(reportRepository.existsByProfileIdAndPeriodStartDateAndPeriodEndDate(
                eq(10L),
                eq(LocalDate.of(2026, 5, 3)),
                eq(LocalDate.of(2026, 5, 11))))
                .thenReturn(true);

        defaultWeeklyReportCreateService.createInitialWeeklyReport(mondayProfile);

        verify(reportRepository, never()).save(any(Report.class));
        verify(reportKeywordRepository, never()).saveAll(anyList());
        verify(reportGuideRepository, never()).saveAll(anyList());
        verify(reportEmotionRepository, never()).saveAll(anyList());
        verify(reportDevelopmentLevelRepository, never()).save(any(ReportDevelopmentLevel.class));
    }

    private Profile buildProfile(Long id, LocalDate birthDate, LocalDateTime createdAt) throws Exception {
        User user = User.create("report-test@example.com", "kakao");
        Profile profile = Profile.create(user, "하린", birthDate, Gender.FEMALE, 4);
        setField(profile, "id", id);
        setField(profile, "createdAt", createdAt);
        setField(profile, "updatedAt", createdAt);
        return profile;
    }

    private Emotion emotion(String emotionName) throws Exception {
        Constructor<Emotion> constructor = Emotion.class.getDeclaredConstructor();
        constructor.setAccessible(true);
        Emotion emotion = constructor.newInstance();
        setField(emotion, "emotionName", emotionName);
        return emotion;
    }

    private void setField(Object target, String fieldName, Object value) throws Exception {
        Field field = target.getClass().getDeclaredField(fieldName);
        field.setAccessible(true);
        field.set(target, value);
    }
}

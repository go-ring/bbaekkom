package com.samulnori.bbaekkom.domain.report.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import com.samulnori.bbaekkom.domain.report.dto.ReportGuideContentDto;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import com.samulnori.bbaekkom.domain.report.entity.Report;
import com.samulnori.bbaekkom.domain.report.entity.ReportDevelopmentLevel;
import com.samulnori.bbaekkom.domain.report.entity.ReportEmotion;
import com.samulnori.bbaekkom.domain.report.entity.ReportGuide;
import com.samulnori.bbaekkom.domain.report.entity.ReportKeyword;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class WeeklyReportDetailResponse {
    private final Long profileId;
    private final String name;
    private final LocalDate birthDate;
    private final String gender;

    private final Long reportId;
    private final LocalDate periodStartDate;
    private final LocalDate periodEndDate;
    private final Integer totalChatSessions;
    private final Integer totalChatDurationSeconds;
    private final Integer daysAfterBirth;
    private final Integer developmentLevelSnapshot;
    private final LocalDateTime createdAt;

    private final KeywordDto keywords;
    private final ParentingRecommendationDto parentingRecommendation;
    private final EmotionStateDto emotionState;
    private final DevelopmentStatusDto developmentStatus;

    public static WeeklyReportDetailResponse from(
            Profile profile,
            Report report,
            List<ReportKeyword> keywords,
            List<ReportGuide> guides,
            List<ReportEmotion> reportEmotions,
            ReportDevelopmentLevel developmentLevel) {
        return WeeklyReportDetailResponse.builder()
                .profileId(profile.getId())
                .name(profile.getName())
                .birthDate(profile.getBirthDate())
                .gender(profile.getGender().name())
                .reportId(report.getId())
                .periodStartDate(report.getPeriodStartDate())
                .periodEndDate(report.getPeriodEndDate())
                .totalChatSessions(report.getTotalChatSessions())
                .totalChatDurationSeconds(report.getTotalChatDurationSeconds())
                .daysAfterBirth(report.getDaysAfterBirth())
                .developmentLevelSnapshot(report.getDevelopmentLevelSnapshot())
                .createdAt(report.getCreatedAt())
                .keywords(KeywordDto.from(report, keywords))
                .parentingRecommendation(ParentingRecommendationDto.from(report, guides))
                .emotionState(EmotionStateDto.from(report, reportEmotions))
                .developmentStatus(DevelopmentStatusDto.from(report, developmentLevel))
                .build();
    }

    @Getter
    @Builder
    public static class KeywordDto {
        private final int totalWordSpoken;
        private final List<TopWordDto> topWords;

        public static KeywordDto from(Report report, List<ReportKeyword> keywords) {
            return KeywordDto.builder()
                    .totalWordSpoken(report.getTotalWordsSpoken())
                    .topWords(keywords.stream()
                            .map(TopWordDto::from)
                            .toList())
                    .build();
        }
    }

    @Getter
    @Builder
    public static class TopWordDto {
        private final Long reportKeywordId;
        private final String keyword;
        private final int frequency;

        public static TopWordDto from(ReportKeyword reportKeyword) {
            return TopWordDto.builder()
                    .reportKeywordId(reportKeyword.getId())
                    .keyword(reportKeyword.getKeyword())
                    .frequency(reportKeyword.getFrequency())
                    .build();
        }
    }

    @Getter
    @Builder
    public static class ParentingRecommendationDto {
        private final List<ParentingGuideDto> parentingGuides;
        private final String parentingRecommendationSummary;

        public static ParentingRecommendationDto from(Report report, List<ReportGuide> guides) {
            return ParentingRecommendationDto.builder()
                    .parentingGuides(guides.stream()
                            .map(ParentingGuideDto::from)
                            .toList())
                    .parentingRecommendationSummary(report.getParentingRecommendationSummary())
                    .build();
        }
    }

    @Getter
    @Builder
    public static class ParentingGuideDto {
        private final String category;
        private final ReportGuideContentDto content;

        public static ParentingGuideDto from(ReportGuide reportGuide) {
            return ParentingGuideDto.builder()
                    .category(reportGuide.getCategory().name())
                    .content(reportGuide.getContent())
                    .build();
        }
    }

    @Getter
    @Builder
    public static class EmotionStateDto {
        private final List<EmotionScoreDto> emotionScores;
        private final String emotionSummary;

        public static EmotionStateDto from(Report report, List<ReportEmotion> reportEmotions) {
            return EmotionStateDto.builder()
                    .emotionScores(reportEmotions.stream()
                            .map(EmotionScoreDto::from)
                            .toList())
                    .emotionSummary(report.getEmotionSummary())
                    .build();
        }
    }

    @Getter
    @Builder
    public static class EmotionScoreDto {
        private final String emotionName;
        private final BigDecimal score;

        public static EmotionScoreDto from(ReportEmotion reportEmotion) {
            return EmotionScoreDto.builder()
                    .emotionName(reportEmotion.getEmotion().getEmotionName())
                    .score(reportEmotion.getScore())
                    .build();
        }
    }

    @Getter
    @Builder
    public static class DevelopmentStatusDto {
        private final BigDecimal mluScore;
        private final BigDecimal mluPeerAvgScore;
        private final BigDecimal sentenceCompletenessPct;
        private final BigDecimal contextUnderstandingScore;
        private final String developmentSummary;

        public static DevelopmentStatusDto from(Report report, ReportDevelopmentLevel developmentLevel) {
            if (developmentLevel == null) {
                return DevelopmentStatusDto.builder()
                        .developmentSummary(report.getDevelopmentSummary())
                        .build();
            }
            return DevelopmentStatusDto.builder()
                    .mluScore(developmentLevel.getMluScore())
                    .mluPeerAvgScore(developmentLevel.getMluPeerAvgScore())
                    .sentenceCompletenessPct(developmentLevel.getSentenceCompletenessPct())
                    .contextUnderstandingScore(developmentLevel.getContextUnderstandingScore())
                    .developmentSummary(report.getDevelopmentSummary())
                    .build();
        }
    }
}

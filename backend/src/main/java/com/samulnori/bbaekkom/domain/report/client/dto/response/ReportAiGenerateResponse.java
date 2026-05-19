package com.samulnori.bbaekkom.domain.report.client.dto.response;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import com.samulnori.bbaekkom.domain.report.dto.ReportGuideContentDto;
import java.math.BigDecimal;
import java.util.List;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@JsonIgnoreProperties(ignoreUnknown = true)
@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ReportAiGenerateResponse {

    private Long profileId;
    private KeywordResponse keywords;
    private ParentingRecommendationResponse parentingRecommendation;
    private EmotionStateResponse emotionState;
    private DevelopmentStatusResponse developmentStatus;

    @Getter
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class KeywordResponse {
        private Integer totalWordsSpoken;
        private List<TopWordResponse> topWords;
    }

    @Getter
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class TopWordResponse {
        private String keyword;
        private Integer frequency;
    }

    @Getter
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class ParentingRecommendationResponse {
        private List<ParentingGuideResponse> parentingGuides;
        private String parentingRecommendationSummary;
    }

    @Getter
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class ParentingGuideResponse {
        private String category;
        private ReportGuideContentDto content;
    }

    @Getter
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class EmotionStateResponse {
        private List<EmotionScoreResponse> emotionScores;
        private String emotionSummary;
    }

    @Getter
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class EmotionScoreResponse {
        private String emotionName;
        private BigDecimal score;
    }

    @Getter
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    @NoArgsConstructor(access = AccessLevel.PROTECTED)
    public static class DevelopmentStatusResponse {
        private BigDecimal mluScore;
        private BigDecimal mluPeerAvgScore;
        private BigDecimal sentenceCompletenessPct;
        private BigDecimal contextUnderstandingScore;
        private String developmentSummary;
    }
}

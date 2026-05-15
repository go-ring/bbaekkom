package com.samulnori.bbaekkom.domain.report.service;

import com.samulnori.bbaekkom.common.enums.Category;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import com.samulnori.bbaekkom.domain.report.dto.ReportGuideContentDto;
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
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DefaultWeeklyReportCreateService {

    private final ReportRepository reportRepository;
    private final ReportKeywordRepository reportKeywordRepository;
    private final ReportGuideRepository reportGuideRepository;
    private final ReportEmotionRepository reportEmotionRepository;
    private final ReportDevelopmentLevelRepository reportDevelopmentLevelRepository;
    private final EmotionRepository emotionRepository;

    @Transactional
    public void createInitialWeeklyReport(Profile profile) {
        LocalDate reportEndDate = profile.getCreatedAt().toLocalDate();
        LocalDate reportStartDate = resolveReportStartDate(reportEndDate);

        if (reportRepository.existsByProfileIdAndPeriodStartDateAndPeriodEndDate(
                profile.getId(),
                reportStartDate,
                reportEndDate)) {
            return;
        }

        ReportTemplate template = selectTemplate(profile, reportEndDate);
        Report report = reportRepository.save(Report.create(
                profile,
                reportStartDate,
                reportEndDate,
                template.totalChatSessions(),
                template.totalChatDurationSeconds(),
                template.totalWordsSpoken(),
                template.parentingRecommendationSummary(),
                template.emotionSummary(),
                template.developmentSummary()));

        reportKeywordRepository.saveAll(template.keywords().stream()
                .map(keyword -> ReportKeyword.create(report, keyword.keyword(), keyword.frequency()))
                .toList());

        reportGuideRepository.saveAll(List.of(
                ReportGuide.create(report, Category.COMMUNICATION, template.communicationGuide()),
                ReportGuide.create(report, Category.EDUCATION, template.educationGuide())));

        Map<String, Emotion> emotionsByName = emotionRepository.findAllByEmotionNameIn(
                        template.emotions().stream()
                                .map(EmotionScore::emotionName)
                                .toList())
                .stream()
                .collect(Collectors.toMap(Emotion::getEmotionName, Function.identity()));

        reportEmotionRepository.saveAll(template.emotions().stream()
                .map(emotionScore -> ReportEmotion.create(
                        report,
                        Objects.requireNonNull(
                                emotionsByName.get(emotionScore.emotionName()),
                                "Emotion master data is missing: " + emotionScore.emotionName()),
                        emotionScore.score()))
                .toList());

        reportDevelopmentLevelRepository.save(ReportDevelopmentLevel.create(
                report,
                template.sentenceCompletenessPct(),
                template.contextUnderstandingScore(),
                template.mluScore(),
                template.mluPeerAvgScore()));
    }

    private LocalDate resolveReportStartDate(LocalDate reportEndDate) {
        return reportEndDate.minusWeeks(1)
                .with(TemporalAdjusters.previousOrSame(DayOfWeek.SUNDAY));
    }

    private ReportTemplate selectTemplate(Profile profile, LocalDate reportEndDate) {
        long ageMonths = Math.max(0, ChronoUnit.MONTHS.between(profile.getBirthDate(), reportEndDate));
        AgeBand ageBand = resolveAgeBand(ageMonths);
        DevelopmentVariant developmentVariant = resolveDevelopmentVariant(ageBand);
        ReportTemplate baseTemplate = switch (ageBand) {
            case TODDLER_EMERGING -> toddlerEmergingTemplate();
            case TODDLER_EXPANDING -> toddlerExpandingTemplate();
            case PRESCHOOL_NARRATIVE -> preschoolNarrativeTemplate();
            case PRESCHOOL_REASONING -> preschoolReasoningTemplate();
        };
        return applyVariant(baseTemplate, ageBand, developmentVariant, ageMonths);
    }

    private AgeBand resolveAgeBand(long ageMonths) {
        if (ageMonths < 30) {
            return AgeBand.TODDLER_EMERGING;
        }
        if (ageMonths < 42) {
            return AgeBand.TODDLER_EXPANDING;
        }
        if (ageMonths < 54) {
            return AgeBand.PRESCHOOL_NARRATIVE;
        }
        return AgeBand.PRESCHOOL_REASONING;
    }

    private DevelopmentVariant resolveDevelopmentVariant(AgeBand ageBand) {
        return switch (ageBand) {
            case TODDLER_EMERGING -> DevelopmentVariant.ADVANCED;
            case TODDLER_EXPANDING -> DevelopmentVariant.AVERAGE;
            case PRESCHOOL_NARRATIVE, PRESCHOOL_REASONING -> DevelopmentVariant.SUPPORT_NEEDED;
        };
    }

    private ReportTemplate applyVariant(
            ReportTemplate baseTemplate,
            AgeBand ageBand,
            DevelopmentVariant developmentVariant,
            long ageMonths) {
        DevelopmentMetrics metrics = buildDevelopmentMetrics(ageBand, developmentVariant, ageMonths);
        List<KeywordFrequency> adjustedKeywords = scaleKeywords(
                baseTemplate.keywords(),
                metrics.totalWordsSpoken(),
                baseTemplate.totalWordsSpoken());
        List<EmotionScore> adjustedEmotions = adjustEmotionScores(baseTemplate.emotions(), developmentVariant);
        return baseTemplate.withMetrics(metrics, adjustedKeywords, adjustedEmotions);
    }

    private DevelopmentMetrics buildDevelopmentMetrics(
            AgeBand ageBand,
            DevelopmentVariant developmentVariant,
            long ageMonths) {
        double progress = ageBand.normalize(ageMonths);
        return switch (ageBand) {
            case TODDLER_EMERGING -> new DevelopmentMetrics(
                    interpolateInt(2, 4, progress, developmentVariant, 0.18),
                    interpolateInt(540, 900, progress, developmentVariant, 0.15),
                    interpolateInt(90, 180, progress, developmentVariant, 0.15),
                    interpolateScore("52.0", "68.0", progress, developmentVariant, "0.12"),
                    interpolateScore("48.0", "64.0", progress, developmentVariant, "0.12"),
                    interpolateScore("1.8", "2.8", progress, developmentVariant, "0.10"),
                    interpolateScore("2.2", "2.9", progress, developmentVariant, "0.08"));
            case TODDLER_EXPANDING -> new DevelopmentMetrics(
                    interpolateInt(3, 5, progress, developmentVariant, 0.15),
                    interpolateInt(840, 1140, progress, developmentVariant, 0.12),
                    interpolateInt(180, 270, progress, developmentVariant, 0.12),
                    interpolateScore("66.0", "78.0", progress, developmentVariant, "0.10"),
                    interpolateScore("62.0", "74.0", progress, developmentVariant, "0.10"),
                    interpolateScore("2.8", "3.7", progress, developmentVariant, "0.08"),
                    interpolateScore("3.0", "3.8", progress, developmentVariant, "0.06"));
            case PRESCHOOL_NARRATIVE -> new DevelopmentMetrics(
                    interpolateInt(4, 6, progress, developmentVariant, 0.12),
                    interpolateInt(1080, 1380, progress, developmentVariant, 0.10),
                    interpolateInt(300, 390, progress, developmentVariant, 0.10),
                    interpolateScore("76.0", "84.0", progress, developmentVariant, "0.08"),
                    interpolateScore("72.0", "81.0", progress, developmentVariant, "0.08"),
                    interpolateScore("4.0", "4.9", progress, developmentVariant, "0.06"),
                    interpolateScore("4.1", "4.8", progress, developmentVariant, "0.05"));
            case PRESCHOOL_REASONING -> new DevelopmentMetrics(
                    interpolateInt(5, 7, progress, developmentVariant, 0.10),
                    interpolateInt(1320, 1560, progress, developmentVariant, 0.08),
                    interpolateInt(410, 520, progress, developmentVariant, 0.08),
                    interpolateScore("84.0", "92.0", progress, developmentVariant, "0.06"),
                    interpolateScore("80.0", "88.0", progress, developmentVariant, "0.06"),
                    interpolateScore("5.1", "6.2", progress, developmentVariant, "0.05"),
                    interpolateScore("5.0", "5.8", progress, developmentVariant, "0.04"));
        };
    }

    private int interpolateInt(
            int min,
            int max,
            double progress,
            DevelopmentVariant developmentVariant,
            double variantOffsetRatio) {
        double value = min + ((max - min) * progress);
        double adjusted = applyVariantOffset(value, min, max, developmentVariant, variantOffsetRatio);
        return (int) Math.round(adjusted);
    }

    private BigDecimal interpolateScore(
            String min,
            String max,
            double progress,
            DevelopmentVariant developmentVariant,
            String variantOffsetRatio) {
        BigDecimal minValue = new BigDecimal(min);
        BigDecimal maxValue = new BigDecimal(max);
        BigDecimal range = maxValue.subtract(minValue);
        BigDecimal value = minValue.add(range.multiply(BigDecimal.valueOf(progress)));
        double adjusted = applyVariantOffset(
                value.doubleValue(),
                minValue.doubleValue(),
                maxValue.doubleValue(),
                developmentVariant,
                new BigDecimal(variantOffsetRatio).doubleValue());
        return BigDecimal.valueOf(adjusted);
    }

    private double applyVariantOffset(
            double value,
            double min,
            double max,
            DevelopmentVariant developmentVariant,
            double variantOffsetRatio) {
        double offset = switch (developmentVariant) {
            case SUPPORT_NEEDED -> -((max - min) * variantOffsetRatio);
            case AVERAGE -> 0.0;
            case ADVANCED -> (max - min) * variantOffsetRatio;
        };
        return Math.max(min, Math.min(max, value + offset));
    }

    private List<KeywordFrequency> scaleKeywords(
            List<KeywordFrequency> keywords,
            Integer adjustedTotalWordsSpoken,
            Integer baseTotalWordsSpoken) {
        double scale = adjustedTotalWordsSpoken.doubleValue() / baseTotalWordsSpoken.doubleValue();
        return keywords.stream()
                .map(keyword -> new KeywordFrequency(
                        keyword.keyword(),
                        Math.max(1, (int) Math.round(keyword.frequency() * scale))))
                .sorted(Comparator.comparingInt(KeywordFrequency::frequency).reversed())
                .toList();
    }

    private List<EmotionScore> adjustEmotionScores(
            List<EmotionScore> emotions,
            DevelopmentVariant developmentVariant) {
        if (developmentVariant == DevelopmentVariant.AVERAGE) {
            return emotions;
        }
        BigDecimal firstDelta = developmentVariant == DevelopmentVariant.ADVANCED
                ? new BigDecimal("0.03")
                : new BigDecimal("-0.03");
        BigDecimal thirdDelta = firstDelta.negate();
        EmotionScore first = emotions.get(0).adjustBy(firstDelta);
        EmotionScore second = emotions.get(1);
        EmotionScore third = emotions.get(2).adjustBy(thirdDelta);
        return List.of(first, second, third);
    }

    private ReportTemplate toddlerEmergingTemplate() {
        return new ReportTemplate(
                3,
                780,
                138,
                joinLines(
                        "일상 단어로 원하는 것을 비교적 분명하게 표현하고 있어요.",
                        "보호자가 짧게 확장해 주면 두세 단어 문장으로 이어지기 좋아요.",
                        "익숙한 사물 이름을 놀이 속에서 반복해 표현 자신감을 키워 주세요."),
                joinLines(
                        "호기심과 안정감이 가장 뚜렷하게 나타났어요.",
                        "낯선 전환 순간에는 약간의 불안도 함께 보였어요.",
                        "지금 아이에게는 짧은 예고와 빠른 반응이 필요해요."),
                joinLines(
                        "또래 연령대 안에서는 핵심 단어를 고르는 속도와 두세 단어 조합 시도가 비교적 앞서 있으며, 익숙한 상황에서는 짧은 문장으로 의미를 빠르게 구성하는 힘이 보입니다.",
                        "생활 맥락과 사물 이름을 연결해 이해하는 능력도 안정적인 편이라 책, 신발, 주스 같은 일상 단어를 상황에 맞게 붙여 쓰는 모습이 자연스럽습니다.",
                        "다음 대화에서는 감정 단어와 선택 표현을 함께 반복해 주어 문장 길이를 조금씩 늘려 가면 현재의 강점이 더 또렷한 표현력으로 이어지기 좋습니다."),
                BigDecimal.valueOf(61.0),
                BigDecimal.valueOf(58.0),
                BigDecimal.valueOf(2.4),
                BigDecimal.valueOf(2.7),
                buildKeywords(
                        keyword("엄마", 18),
                        keyword("물", 15),
                        keyword("이거", 14),
                        keyword("아빠", 12),
                        keyword("공", 10),
                        keyword("책", 9),
                        keyword("주스", 8),
                        keyword("신발", 7),
                        keyword("자동차", 6),
                        keyword("강아지", 5)),
                buildEmotions(
                        emotion("CURIOSITY", "0.43"),
                        emotion("CALMNESS", "0.31"),
                        emotion("ANXIETY", "0.26")),
                buildGuide(
                        "일상 단어로 원하는 것을 먼저 표현하려는 힘이 좋아요.\n반응을 받으면 두세 단어 조합으로 확장하려는 모습이 보여요.",
                        guide(1, "감정-요청 두 단어 확장", "감정 단어와 요청 문장을 붙여 말해보기", List.of(
                                "자료 준비하기: 공, 책, 자동차처럼 아이가 자주 찾는 물건 두세 개를 보이게 놓고 고르게 해 주세요.",
                                "말 걸기: 아이가 \"물\", \"엄마\"처럼 한 단어를 말하면 \"물 줘\", \"엄마 같이\"처럼 바로 두세 단어 모델을 들려주세요.",
                                "표현 확장하기: 아이가 따라 하거나 비슷하게 말하면 같은 뜻을 한 번 더 또렷하게 반복해 주고 즉시 반응해 주세요.",
                                "마무리하기: 원하는 것을 받은 뒤에는 \"말로 잘 알려줘서 바로 알 수 있었어\"처럼 표현의 효과를 연결해 주세요.")),
                        guide(2, "기다림 예고 대화", "기다리는 순간을 짧은 예고 문장으로 버텨보기", List.of(
                                "상황 만들기: 물건을 바로 줄 수 없을 때는 10~20초 정도의 짧은 기다림부터 시작해 성공 경험을 만들어 주세요.",
                                "표현 들려주기: \"지금 기다려\", \"다음은 자동차\"처럼 짧고 예측 가능한 말로 순서를 먼저 알려 주세요.",
                                "눈으로 보여주기: 손가락으로 숫자를 세거나 물건을 차례대로 가리키며 기다림을 눈으로도 보이게 해 주세요.",
                                "칭찬하기: 기다린 뒤에는 원하는 것을 주면서 \"기다리고 말해줘서 금방 도와줄 수 있었어\"라고 구체적으로 칭찬해 주세요."))),
                buildGuide(
                        "생활 속 사물 이름을 실제 맥락과 잘 연결해요.\n새로운 기준은 짧은 힌트가 있을 때 더 잘 따라와요.",
                        guide(1, "사물 분류 탐색", "비슷한 물건끼리 묶으며 이름과 특징 말해보기", List.of(
                                "자료 준비하기: 자동차, 공, 강아지, 컵처럼 서로 다른 범주의 그림 카드나 장난감을 4~6개만 먼저 준비해 주세요.",
                                "질문하기: \"자동차는 어디에 둘까?\", \"강아지는 어느 쪽일까?\"처럼 짧고 분명하게 물어봐 주세요.",
                                "표현 확장하기: 아이가 고르면 \"빨간 자동차\", \"마시는 컵\"처럼 특징 한 가지를 덧붙여 들려주세요.",
                                "마무리하기: 마지막에는 하나를 바꿔 놓고 \"어떤 게 달라졌지?\"라고 다시 확인해 분류 경험을 마무리해 주세요.")),
                        guide(2, "생활 장면 이름 붙이기", "하루 일과 속 물건과 행동에 이름 붙여보기", List.of(
                                "장면 고르기: 신발 신기, 물 마시기, 책 보기처럼 매일 반복되는 장면에서 시작해 주세요.",
                                "표현 들려주기: \"신발 신어\", \"물 마셔\", \"책 보자\"처럼 행동과 사물 이름을 함께 붙여 말해 주세요.",
                                "반복하기: 아이가 단어를 따라 하거나 가리키면 같은 표현을 하루에 여러 번 짧게 반복해 주세요.",
                                "생활로 이어가기: 익숙한 생활 맥락에서 반복한 단어는 다른 장소에서도 스스로 꺼내 쓸 가능성이 높아집니다."))));
    }

    private ReportTemplate toddlerExpandingTemplate() {
        return new ReportTemplate(
                4,
                1020,
                226,
                joinLines(
                        "질문어를 사용해 관심과 선호를 말로 구분하고 있어요.",
                        "익숙한 주제에 짧은 이유를 붙이는 연습이 도움이 돼요.",
                        "비교와 분류 놀이로 이해한 내용을 다시 말하는 힘을 키워 주세요."),
                joinLines(
                        "호기심과 즐거움이 주로 나타났어요.",
                        "상황이 바뀔 때는 잠깐 헷갈리는 모습도 보였어요.",
                        "지금 아이에게는 선택지를 줄이고 핵심 단어를 문장으로 넓혀 주는 도움이 필요해요."),
                joinLines(
                        "또래 평균 범위 안에서 짧은 문장을 안정적으로 만들며 핵심 어순을 유지하는 힘이 차분하게 자라고 있습니다.",
                        "맥락 단서를 활용한 이해는 무난하지만, 이유나 비교가 들어간 문장은 천천히 풀어 줄 때 더 정확하게 반응하는 편입니다.",
                        "다음 대화에서는 왜, 어떻게 같은 질문어를 활용해 이유 설명과 선택 말하기를 짧게 반복해 주면 문장 완성도와 이해 범위를 함께 넓히기 좋습니다."),
                BigDecimal.valueOf(72.0),
                BigDecimal.valueOf(69.0),
                BigDecimal.valueOf(3.2),
                BigDecimal.valueOf(3.5),
                buildKeywords(
                        keyword("왜", 19),
                        keyword("이름", 17),
                        keyword("친구", 16),
                        keyword("어떻게", 14),
                        keyword("블록", 12),
                        keyword("물", 10),
                        keyword("우유", 9),
                        keyword("꽃", 8),
                        keyword("동물", 7),
                        keyword("장난감", 6)),
                buildEmotions(
                        emotion("CURIOSITY", "0.39"),
                        emotion("HAPPINESS", "0.35"),
                        emotion("CONFUSION", "0.26")),
                buildGuide(
                        "질문어를 쓰며 원하는 것에 이유를 붙이기 시작했어요.\n선택지가 많을 때는 순서를 정리해 주면 다시 말로 이어가요.",
                        guide(1, "이유 붙여 말하기", "원하는 것 뒤에 이유 한마디 더 붙여 말해보기", List.of(
                                "대화 시작하기: 블록, 장난감, 우유처럼 아이가 고르기 쉬운 대상 앞에서 \"무엇을 원해?\"를 먼저 물어봐 주세요.",
                                "말 붙이기: 아이가 선택하면 \"왜?\", \"어떻게?\"를 덧붙여 \"친구\", \"재미\"처럼 한 단어 이유라도 붙여 보게 도와주세요.",
                                "기다려 주기: 바로 답이 안 나오면 3~5초 정도 기다린 뒤 보호자가 짧은 선택지 두 개만 제시해 주세요.",
                                "피드백하기: 이유가 짧아도 \"네가 왜 그런지 말해줘서 알기 쉬웠어\"처럼 내용 중심으로 반응해 주세요.")),
                        guide(2, "차례 바꾸기 대화", "주고받기 차례를 번갈아 가며 짧게 이어보기", List.of(
                                "놀이 준비하기: 공 굴리기, 블록 쌓기처럼 차례가 분명하고 규칙이 단순한 놀이를 골라 주세요.",
                                "표현 반복하기: \"내 차례\", \"네 차례\", \"다음\" 같은 핵심 단어를 실제 행동과 함께 반복해 주세요.",
                                "표현 확장하기: 아이가 한 단어 또는 짧은 문장으로 말하면 보호자가 같은 의미를 조금 더 길게 받아 주세요.",
                                "응용하기: 놀이가 끝난 뒤에는 \"누가 먼저?\", \"어떻게 했지?\"를 물어 기억과 설명을 함께 연결해 주세요."))),
                buildGuide(
                        "눈에 보이는 대상의 공통점과 차이점에 관심을 보여요.\n새 과제는 익숙한 기준 하나부터 잡아 주면 이해가 쉬워져요.",
                        guide(1, "같은 것 다른 것 찾기", "두 대상을 비교하며 기준을 말해보기", List.of(
                                "자료 준비하기: 색이나 크기가 다른 블록 두세 개, 동물 그림 두 장처럼 비교하기 쉬운 재료를 준비해 주세요.",
                                "질문하기: \"무엇이 같아?\", \"무엇이 달라?\"를 번갈아 묻되 한 번에 기준 하나씩만 다뤄 주세요.",
                                "말 정리하기: 아이가 \"꽃\", \"파랑\"처럼 단어 하나로 말하면 \"색이 달라\", \"모양이 같아\"로 정리해 주세요.",
                                "표현 확장하기: 마지막에는 \"어떤 걸 고를래?\"를 물어 비교 결과를 선택 말하기로 이어 주세요.")),
                        guide(2, "작은 문제 해결 놀이", "생활 속 간단한 문제를 말로 풀어보기", List.of(
                                "상황 만들기: 장난감 뚜껑이 안 열리거나 블록이 무너지는 작은 문제를 놀이 속에 자연스럽게 넣어 주세요.",
                                "질문하기: \"어떻게 할까?\"를 먼저 묻고 바로 해결해 주지 말고 생각할 시간을 주세요.",
                                "힌트 주기: 필요하면 \"밀까? 돌릴까?\"처럼 짧은 선택 힌트 두 개만 제공해 주세요.",
                                "경험 정리하기: 해결 후에는 \"어떤 방법이 됐어?\"를 한 번 더 말하게 해 문제 해결 경험을 언어로 남겨 주세요."))));
    }

    private ReportTemplate preschoolNarrativeTemplate() {
        return new ReportTemplate(
                5,
                1260,
                348,
                joinLines(
                        "익숙한 주제에는 관심이 분명하지만 말의 흐름이 중간에 끊기기도 해요.",
                        "감정과 이유를 짧게 함께 말하는 연습이 도움이 돼요.",
                        "관심 주제로 순서 말하기와 분류 설명을 반복해 주세요."),
                joinLines(
                        "호기심이 크지만 설명할 때 혼란이 함께 나타났어요.",
                        "편안한 상황에서는 차분함도 유지되는 편이에요.",
                        "지금 아이에게는 말할 순서와 감정 단어를 짚어 주는 도움이 필요해요."),
                joinLines(
                        "또래 안에서는 문장 안에 사건 순서와 이유를 함께 담는 힘이 아직 완전히 안정되지는 않아, 말하고 싶은 내용이 있어도 핵심이 짧게 끊기는 경우가 있습니다.",
                        "맥락 단서를 종합해 이해하는 능력도 자라고 있지만, 이야기의 앞뒤를 연결하거나 규칙의 이유를 설명할 때는 한 단계씩 구조를 잡아 주는 도움이 효과적입니다.",
                        "다음 대화에서는 \"먼저-다음-마지막\" 틀과 짧은 이유 문장을 함께 사용해 이야기 조직력과 설명의 자신감을 천천히 끌어올리는 것이 좋습니다."),
                BigDecimal.valueOf(81.0),
                BigDecimal.valueOf(78.0),
                BigDecimal.valueOf(4.6),
                BigDecimal.valueOf(4.4),
                buildKeywords(
                        keyword("친구", 24),
                        keyword("책", 18),
                        keyword("이야기", 16),
                        keyword("그림", 15),
                        keyword("공룡", 13),
                        keyword("의사", 11),
                        keyword("가족", 10),
                        keyword("음식", 9),
                        keyword("동물", 8),
                        keyword("모양", 7)),
                buildEmotions(
                        emotion("CURIOSITY", "0.38"),
                        emotion("CONFUSION", "0.34"),
                        emotion("CALMNESS", "0.28")),
                buildGuide(
                        "관심 주제에 대해 말하고 싶은 의지는 분명해요.\n사건 순서와 감정은 말틀로 잡아 줄 때 더 잘 이어져요.",
                        guide(1, "하루 한 장면 회상 대화", "재미있었던 일을 순서대로 말해보기", List.of(
                                "대화 시작하기: 친구, 그림책, 공룡 놀이처럼 아이가 기억하기 쉬운 장면 하나만 골라 짧게 떠올리게 해 주세요.",
                                "말틀 사용하기: \"먼저-그다음-마지막\" 세 칸 말틀을 보호자가 먼저 말해 주고 아이가 한 칸씩 채우게 해 주세요.",
                                "감정 붙이기: 각 장면 뒤에 \"기분\"을 한 단어라도 붙이게 도와 감정과 사건을 함께 묶어 주세요.",
                                "표현 확장하기: 아이가 짧게 말한 내용을 보호자가 한 문장으로 다시 정리해 들려주면 다음 발화의 모델이 됩니다.")),
                        guide(2, "관계 상황 다시 말하기", "친구나 보호자와 있었던 일을 감정까지 포함해 말해보기", List.of(
                                "상황 고르기: 친구와 장난감을 나눴던 일, 보호자와 책을 읽은 일처럼 관계가 드러나는 작은 사건 하나를 고르세요.",
                                "질문하기: \"무슨 일이 있었어?\", \"기분은 어땠어?\"를 순서대로 물어 한 번에 한 정보만 꺼내게 해 주세요.",
                                "관점 전환하기: 대답이 끝나면 \"친구는 어땠을까?\"를 한 번만 덧붙여 다른 사람 마음도 짚어 주세요.",
                                "마무리하기: 마지막에는 다음에 쓸 수 있는 짧은 말 한 문장을 함께 정해 실제 상황과 연결해 주세요."))),
                buildGuide(
                        "관심 주제를 분류하고 예측할 때는 단계별 도움이 필요해요.\n기준을 짧게 정리해 주면 이해와 표현이 함께 좋아져요.",
                        guide(1, "분류 후 이유 설명", "같은 기준으로 묶은 뒤 왜 그렇게 묶었는지 말해보기", List.of(
                                "자료 준비하기: 동물, 음식, 가족 관련 그림처럼 범주가 뚜렷한 자료를 6개 안팎으로 간단하게 준비해 주세요.",
                                "묶어 보기: 아이가 먼저 묶어 본 뒤 \"왜 같이 두었어?\"를 물어 기준을 짧게 말하게 도와 주세요.",
                                "힌트 주기: 답이 막히면 \"사는 곳\", \"먹는 것\"처럼 기준 하나만 힌트로 제공해 주세요.",
                                "표현 확장하기: 마지막에는 그림 한 장을 더 넣고 어디에 둘지, 왜 그런지 짧게 예측해 보게 해 주세요.")),
                        guide(2, "예측하고 확인하기", "결과를 먼저 예상하고 실제 결과와 비교해보기", List.of(
                                "활동 고르기: 물에 뜨는 물건이나 자석에 붙는 물건처럼 눈으로 바로 확인할 수 있는 활동을 골라 주세요.",
                                "질문하기: 시작 전에 \"어떻게 될까?\"를 묻고 이유는 한두 단어로라도 말하게 해 주세요.",
                                "결과 확인하기: 결과를 본 뒤에는 \"맞았어? 달랐어?\"를 먼저 묻고, 그다음 이유를 다시 짚어 주세요.",
                                "순서 정리하기: 예측-확인-이유 순서를 반복해 주면 생각을 끝까지 붙잡는 연습에 도움이 됩니다."))));
    }

    private ReportTemplate preschoolReasoningTemplate() {
        return new ReportTemplate(
                6,
                1440,
                472,
                joinLines(
                        "관심 주제는 넓지만 이유와 결과를 끝까지 연결하는 힘은 더 자라는 중이에요.",
                        "생각을 짧게 정리한 뒤 상대 입장을 짚는 연습이 도움이 돼요.",
                        "예측과 확인 순서를 반복해 설명을 구조화하는 힘을 키워 주세요."),
                joinLines(
                        "호기심이 뚜렷하지만 설명 상황에서는 불안도 함께 나타났어요.",
                        "차분한 대화에서는 안정감을 회복하는 모습도 보여요.",
                        "지금 아이에게는 충분한 말할 시간과 명확한 피드백이 필요해요."),
                joinLines(
                        "또래 안에서는 완전한 문장 안에 이유, 순서, 비교 표현을 모두 안정적으로 넣는 힘이 아직 충분히 자리 잡지는 않아 설명이 부분적으로 끊기는 모습이 나타납니다.",
                        "맥락을 종합해 핵심을 파악하는 능력도 성장 중이지만, 복합 지시나 긴 이야기에서는 중요한 단서를 다시 짚어 줄 때 이해가 더 선명해지는 편입니다.",
                        "다음 대화 지도에서는 근거 한 가지를 먼저 말하고 결론을 한 문장으로 마무리하는 연습을 반복해 설명의 논리성과 자신감을 함께 키워 주는 것이 좋습니다."),
                BigDecimal.valueOf(89.0),
                BigDecimal.valueOf(85.0),
                BigDecimal.valueOf(5.8),
                BigDecimal.valueOf(5.4),
                buildKeywords(
                        keyword("이야기", 26),
                        keyword("학교", 21),
                        keyword("친구", 17),
                        keyword("실험", 15),
                        keyword("약속", 14),
                        keyword("글자", 12),
                        keyword("숫자", 11),
                        keyword("과일", 10),
                        keyword("어제", 9),
                        keyword("내일", 8)),
                buildEmotions(
                        emotion("CURIOSITY", "0.36"),
                        emotion("ANXIETY", "0.33"),
                        emotion("CALMNESS", "0.31")),
                buildGuide(
                        "관심 주제는 넓지만 이유와 감정을 함께 정리하는 데 도움이 필요해요.\n말의 구조를 먼저 잡아 주면 표현이 더 안정적으로 이어져요.",
                        guide(1, "생각-이유-감정 말하기", "의견 뒤에 이유와 감정을 순서대로 덧붙여 말해보기", List.of(
                                "말틀 보여주기: \"내 생각\", \"이유\", \"기분\" 세 단어를 먼저 보여 주고 한 칸씩 채우듯 말하게 도와 주세요.",
                                "주제 고르기: 학교, 친구, 약속처럼 실제로 경험한 장면을 고르면 말할 단서가 더 쉽게 떠오릅니다.",
                                "표현 확장하기: 아이가 이유를 빼먹으면 보호자가 핵심 단어 하나만 짚어 주고 다시 말할 기회를 주세요.",
                                "반영하기: 보호자도 같은 틀로 자신의 생각을 짧게 말해 주면 설명 구조를 따라 배우기 쉽습니다.")),
                        guide(2, "상대 입장 바꿔 말하기", "같은 상황을 다른 사람 입장에서 다시 설명해보기", List.of(
                                "상황 고르기: 친구와 약속을 지키지 못했거나 차례를 기다렸던 일처럼 인물 관계가 드러나는 장면을 골라 주세요.",
                                "질문하기: \"너는 어땠어?\", \"친구는 어땠을까?\"를 차례로 물어 입장을 나눠 생각하게 해 주세요.",
                                "힌트 주기: 답이 막히면 표정, 목소리, 행동 가운데 하나를 힌트로 주어 감정을 떠올리게 해 주세요.",
                                "실제로 써 보기: 마지막에는 다음에 실제로 써 볼 수 있는 짧은 문장 하나를 함께 정해 주세요."))),
                buildGuide(
                        "학교 생활과 닮은 주제에 관심은 있지만 예측 근거 설명은 더 구조화가 필요해요.\n복잡한 설명은 결론을 짧게 정리해 주면 이해가 쉬워져요.",
                        guide(1, "예측-검증 미니 실험", "결과를 예상하고 관찰 뒤 근거를 다시 말해보기", List.of(
                                "활동 준비하기: 물에 뜨는 물건, 자석 반응, 그림자 길이처럼 바로 확인할 수 있는 간단한 활동을 골라 주세요.",
                                "예측하기: 시작 전에 \"어떻게 될까?\"를 묻고, 이유는 한 문장보다 짧아도 괜찮으니 먼저 말하게 해 주세요.",
                                "검증하기: 결과를 본 뒤에는 정답 여부보다 \"왜 그렇게 됐는지\"를 다시 말해 보게 도와 주세요.",
                                "정리하기: 마지막에는 \"내 생각\"과 \"진짜 결과\"를 한 문장씩만 정리해 말하게 해 주세요.")),
                        guide(2, "설명 구조화 놀이", "핵심만 골라 짧게 설명하고 다시 요약해보기", List.of(
                                "주제 고르기: 학교, 숫자 놀이, 글자 카드, 좋아하는 과일처럼 아이가 익숙한 내용을 골라 주세요.",
                                "구조 보여주기: \"이름-특징-이유\" 세 칸 구조를 먼저 보여 주고 한 칸씩 말하게 해 주세요.",
                                "피드백하기: 설명이 길어져 흐트러지면 핵심 단어 두세 개만 짚어 주고 다시 정리해 말하게 해 주세요.",
                                "마무리하기: 끝에는 \"한 문장으로 말하면?\"을 물어 핵심만 남기는 연습으로 마무리해 주세요."))));
    }

    private List<KeywordFrequency> buildKeywords(KeywordFrequency... keywords) {
        return List.of(keywords);
    }

    private List<EmotionScore> buildEmotions(EmotionScore... emotions) {
        return List.of(emotions);
    }

    private ReportGuideContentDto buildGuide(
            String observation,
            ReportGuideContentDto.GuideItemDto firstGuide,
            ReportGuideContentDto.GuideItemDto secondGuide) {
        return ReportGuideContentDto.builder()
                .observation(observation)
                .guides(List.of(firstGuide, secondGuide))
                .build();
    }

    private ReportGuideContentDto.GuideItemDto guide(
            int step,
            String title,
            String action,
            List<String> details) {
        return ReportGuideContentDto.GuideItemDto.builder()
                .step(step)
                .title(title)
                .action(action)
                .details(details)
                .build();
    }

    private KeywordFrequency keyword(String keyword, int frequency) {
        return new KeywordFrequency(keyword, frequency);
    }

    private EmotionScore emotion(String emotionName, String score) {
        return new EmotionScore(emotionName, new BigDecimal(score));
    }

    private String joinLines(String... lines) {
        return String.join("\n", lines);
    }

    private record ReportTemplate(
            Integer totalChatSessions,
            Integer totalChatDurationSeconds,
            Integer totalWordsSpoken,
            String parentingRecommendationSummary,
            String emotionSummary,
            String developmentSummary,
            BigDecimal sentenceCompletenessPct,
            BigDecimal contextUnderstandingScore,
            BigDecimal mluScore,
            BigDecimal mluPeerAvgScore,
            List<KeywordFrequency> keywords,
            List<EmotionScore> emotions,
            ReportGuideContentDto communicationGuide,
            ReportGuideContentDto educationGuide) {

        private ReportTemplate {
            keywords = keywords.stream()
                    .sorted(Comparator.comparingInt(KeywordFrequency::frequency).reversed())
                    .toList();
        }

        private ReportTemplate withMetrics(
                DevelopmentMetrics metrics,
                List<KeywordFrequency> keywords,
                List<EmotionScore> emotions) {
            return new ReportTemplate(
                    metrics.totalChatSessions(),
                    metrics.totalChatDurationSeconds(),
                    metrics.totalWordsSpoken(),
                    parentingRecommendationSummary,
                    emotionSummary,
                    developmentSummary,
                    metrics.sentenceCompletenessPct(),
                    metrics.contextUnderstandingScore(),
                    metrics.mluScore(),
                    metrics.mluPeerAvgScore(),
                    keywords,
                    emotions,
                    communicationGuide,
                    educationGuide);
        }
    }

    private record KeywordFrequency(String keyword, int frequency) {
    }

    private record EmotionScore(String emotionName, BigDecimal score) {

        private EmotionScore adjustBy(BigDecimal delta) {
            return new EmotionScore(emotionName, score.add(delta));
        }
    }

    private record DevelopmentMetrics(
            Integer totalChatSessions,
            Integer totalChatDurationSeconds,
            Integer totalWordsSpoken,
            BigDecimal sentenceCompletenessPct,
            BigDecimal contextUnderstandingScore,
            BigDecimal mluScore,
            BigDecimal mluPeerAvgScore) {
    }

    private enum DevelopmentVariant {
        SUPPORT_NEEDED,
        AVERAGE,
        ADVANCED
    }

    private enum AgeBand {
        TODDLER_EMERGING(19, 30),
        TODDLER_EXPANDING(30, 42),
        PRESCHOOL_NARRATIVE(42, 54),
        PRESCHOOL_REASONING(54, 72);

        private final long minMonthsInclusive;
        private final long maxMonthsExclusive;

        AgeBand(long minMonthsInclusive, long maxMonthsExclusive) {
            this.minMonthsInclusive = minMonthsInclusive;
            this.maxMonthsExclusive = maxMonthsExclusive;
        }

        private double normalize(long ageMonths) {
            long clampedAge = Math.max(minMonthsInclusive, Math.min(ageMonths, maxMonthsExclusive - 1));
            long span = Math.max(1, maxMonthsExclusive - minMonthsInclusive - 1);
            return (double) (clampedAge - minMonthsInclusive) / span;
        }
    }
}

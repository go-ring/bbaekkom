import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Image,
  ImageBackground,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type {
  NativeScrollEvent,
  NativeSyntheticEvent,
  ImageStyle,
  ImageSourcePropType,
  StyleProp,
  ViewStyle,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import type {
  DevelopmentBarsProps,
  EmotionBarProps,
  EmotionDonutProps,
  ParentingGuideCardProps,
  ParentingGuide,
  ParentingGuideStep,
  WeeklyReportDetail,
  WeeklyReportSectionProps,
} from '../../types/report';
import { formatEmotionName } from '../../utils/report/formatEmotionName';
import { formatReportDurationSeconds } from '../../utils/report/formatReportDuration';
import WordCloud from './WordCloud';

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);

const REPORT_PAGE_HEIGHT_RATIO = 1.96;
const REPORT_HORIZONTAL_MARGIN = 48;
const REPORT_PAGINATION_SPACE = 64;
const REPORT_PAGINATION_GAP = 7;
const REPORT_SCROLL_BOTTOM_SPACE = 80;

const TEACHER_MASCOT_CARD_IMAGE = require('../../assets/images/mascot/mascot-teacher-card.webp');
const REPORT_COVER_BACKGROUND_IMAGE = require('../../assets/images/report/background.webp');
const REPORT_COVER_HIGHLIGHT_IMAGE = require('../../assets/images/report/highlights.webp');
const REPORT_CHAT_COUNT_CARD_IMAGE = require('../../assets/images/report/chat-count-card.webp');
const REPORT_CHAT_TIME_CARD_IMAGE = require('../../assets/images/report/chat-time-card.webp');
const BEAR_BOOK_IMAGE = require('../../assets/images/mascot/bear-book.webp');
const HAPPY_BBAEKKOM_IMAGE = require('../../assets/images/mascot/happy_bbaekkom.webp');
const MASCOT_FIRE_WAVE_IMAGE = require('../../assets/images/mascot/mascot-fire-wave.webp');
const MASCOT_TEACHER_REPORT_IMAGE = require('../../assets/images/mascot/mascot-teacher-report.webp');
const REPORT_BEAR_PIN_IMAGE = require('../../assets/images/report/bear-pin.webp');
const REPORT_SITUATION_IMAGE = require('../../assets/images/report/situation.webp');
const REPORT_EXPRESSION_OF_EMOTION_IMAGE = require('../../assets/images/report/expression-of-emotion.webp');
const REPORT_FEELING_OF_NEED_IMAGE = require('../../assets/images/report/feeling-of-need.webp');
const REPORT_TABLE_OF_CONVERSATION_IMAGE = require('../../assets/images/report/table-of-conversation.webp');
const REPORT_TABLE_OF_EMOTION_IMAGE = require('../../assets/images/report/table-of-emotion.webp');
const REPORT_TABLE_OF_EXPRESSION_IMAGE = require('../../assets/images/report/table-of-expression.webp');
const REPORT_TABLE_OF_GROWTH_IMAGE = require('../../assets/images/report/table-of-growth.webp');
const REPORT_TABLE_OF_TOY_IMAGE = require('../../assets/images/report/table-of-toy.webp');
const REPORT_TABLE_OF_WORD_IMAGE = require('../../assets/images/report/table-of-word.webp');

const REPORT_COVER_TITLE_FONT = Platform.select({
  ios: 'Cafe24 Ssurround OTF Bold',
  android: 'Cafe24Ssurround',
  default: 'Cafe24Ssurround',
});

const COVER_TITLE_HIGHLIGHT_STYLE = {
  height: 187,
  left: -63,
  top: -23,
  width: 280,
} as const;

const COVER_MASCOT_CARD_STYLE = {
  height: 302,
  width: 467,
} as const;

const COVER_TITLE_TEXT_STYLE = {
  fontFamily: REPORT_COVER_TITLE_FONT,
  fontSize: 35,
  lineHeight: 40,
  textShadowColor: '#000000',
  textShadowOffset: { width: 0.7, height: 0 },
  textShadowRadius: 0,
} as const;

const COVER_STAT_VALUE_TEXT_STYLE = {
  fontFamily: REPORT_COVER_TITLE_FONT,
  lineHeight: 33,
} as const;
const COVER_STAT_CARD_STYLE = {
  height: 80,
} as const;
const COVER_SCROLL_CONTENT_STYLE = {
  paddingBottom: REPORT_SCROLL_BOTTOM_SPACE + 1.5,
} as const;

const REPORT_YELLOW_SHADOW_STYLE = {
  elevation: 8,
  shadowColor: '#FEDA33',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.42,
  shadowRadius: 14,
} as const;

const REPORT_BLUE_SHADOW_STYLE = {
  elevation: 8,
  shadowColor: '#66C8F2',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.38,
  shadowRadius: 14,
} as const;

const REPORT_PURPLE_SHADOW_STYLE = {
  elevation: 8,
  shadowColor: '#A78BFA',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0.38,
  shadowRadius: 14,
} as const;

const WORD_CARD_MASCOT_IMAGE_STYLE = {
  bottom: -160,
  height: 385,
  right: -30,
  width: 350,
} as const;

const GUIDE_SUMMARY_BEAR_BOOK_IMAGE_STYLE = {
  bottom: -85,
  elevation: 4,
  height: 124,
  right: -20,
  width: 124,
  zIndex: 4,
} as const;

const GUIDE_SUMMARY_FIRE_IMAGE_STYLE = {
  height: 58,
  left: -10,
  top: -2,
  width: 58,
  zIndex: 10,
} as const;

const TABLE_OF_WORD_ICON_STYLE = {
  height: 54,
  marginRight: 7,
  transform: [{ translateX: 0 }, { translateY: 0 }, { scaleX: 0.95 }],
  width: 56,
} as const;

const TABLE_OF_EMOTION_ICON_STYLE = {
  height: 54,
  marginRight: 7,
  transform: [{ translateX: 0 }, { translateY: 0 }, { scaleX: 0.95 }],
  width: 56,
} as const;

const TABLE_OF_CONVERSATION_ICON_STYLE = {
  height: 50,
  marginRight: 7,
  transform: [{ translateX: 0 }, { translateY: 0 }],
  width: 50,
} as const;

const TABLE_OF_TOY_ICON_STYLE = {
  height: 50,
  marginRight: 7,
  transform: [{ translateX: 0 }, { translateY: 0 }],
  width: 50,
} as const;

const TABLE_OF_EXPRESSION_ICON_STYLE = {
  height: 54,
  transform: [{ translateX: 0 }, { translateY: -6 }],
  width: 56,
} as const;

const TABLE_OF_GROWTH_ICON_STYLE = {
  height: 47,
  transform: [{ translateX: 0 }, { translateY: 0 }],
  width: 47,
} as const;

const DEVELOPMENT_HAPPY_BBAEKKOM_IMAGE_STYLE = {
  bottom: -8,
  height: 96,
  right: 8,
  width: 90,
} as const;

const COVER_STAT_VALUE_POSITION_BY_VARIANT = {
  chat: {
    left: 16,
    top: 34,
  },
  time: {
    left: 16,
    top: 34,
  },
} as const;

const COVER_STAT_IMAGE_BY_VARIANT = {
  chat: REPORT_CHAT_COUNT_CARD_IMAGE,
  time: REPORT_CHAT_TIME_CARD_IMAGE,
} as const;

const EMOTION_COLORS = ['#FFD21E', '#66D4FF', '#FF859F', '#A9E241'];
const EMOTION_COLOR_CLASSES = [
  'bg-profile-yellow',
  'bg-profile-blue',
  'bg-button-pink',
  'bg-profile-green',
];
const EMOTION_SUMMARY_IMAGE_BY_INDEX = [
  REPORT_SITUATION_IMAGE,
  REPORT_EXPRESSION_OF_EMOTION_IMAGE,
  REPORT_FEELING_OF_NEED_IMAGE,
] as const;

function WeeklyReportSection({
  availableHeight = 0,
  report,
}: WeeklyReportSectionProps) {
  const { width } = useWindowDimensions();
  const [currentPage, setCurrentPage] = useState(0);
  const scrollViewRef = useRef<ScrollView>(null);
  const scrollX = useSharedValue(0);
  const pagerWidth = Math.max(width, 1);
  const maxReportHeight =
    availableHeight > REPORT_PAGINATION_SPACE
      ? availableHeight - REPORT_PAGINATION_SPACE
      : Number.POSITIVE_INFINITY;
  const maxReportWidthByHeight = Math.floor(
    maxReportHeight / REPORT_PAGE_HEIGHT_RATIO,
  );
  const reportCardWidth = Math.max(
    Math.min(width - REPORT_HORIZONTAL_MARGIN, maxReportWidthByHeight),
    1,
  );
  const pageHeight = Math.round(reportCardWidth * REPORT_PAGE_HEIGHT_RATIO);
  const sectionHeight =
    availableHeight > 0
      ? availableHeight
      : pageHeight + REPORT_PAGINATION_SPACE;
  const carouselOffsetTop = Math.max(
    Math.round((sectionHeight - pageHeight) / 2),
    0,
  );
  const paginationOffsetTop =
    carouselOffsetTop + pageHeight + REPORT_PAGINATION_GAP;
  const pageSizeStyle = useMemo<StyleProp<ViewStyle>>(
    () => ({ height: pageHeight }),
    [pageHeight],
  );
  const sectionSizeStyle = useMemo<StyleProp<ViewStyle>>(
    () => ({ height: sectionHeight }),
    [sectionHeight],
  );
  const carouselPositionStyle = useMemo<StyleProp<ViewStyle>>(
    () => ({ height: pageHeight, top: carouselOffsetTop }),
    [carouselOffsetTop, pageHeight],
  );
  const paginationPositionStyle = useMemo<StyleProp<ViewStyle>>(
    () => ({ top: paginationOffsetTop }),
    [paginationOffsetTop],
  );
  const navButtonPositionStyle = useMemo<StyleProp<ViewStyle>>(
    () => ({
      left: (pagerWidth - reportCardWidth) / 2 + 16,
      right: (pagerWidth - reportCardWidth) / 2 + 16,
      top: carouselOffsetTop + pageHeight - 72,
    }),
    [carouselOffsetTop, pageHeight, pagerWidth, reportCardWidth],
  );
  const parentingSummary = getSummaryText(
    report.parentingRecommendation.parentingRecommendationSummary,
  );
  const parentingGuides = Array.isArray(
    report.parentingRecommendation.parentingGuides,
  )
    ? report.parentingRecommendation.parentingGuides
    : [];
  const emotionScores = Array.isArray(report.emotionState.emotionScores)
    ? report.emotionState.emotionScores
    : [];
  const guidePages = parentingGuides.length
    ? parentingGuides.map((guide, index) => ({
        key: `${guide.category}-${index}`,
        title: `${getGuideLabel(guide.category)} 가이드`,
        subtitle:
          guide.category === 'EDUCATION'
            ? '관심과 배움을 넓혀주는 놀이를 모았어요'
            : '아이와 더 편하게 이야기하는 방법이에요',
        guide,
      }))
    : [
        {
          key: 'guide-empty',
          title: '육아 가이드',
          subtitle: '우리 아이를 위한 맞춤 가이드예요',
          guide: null,
        },
      ];
  const pages = [
    { key: 'cover', title: '표지' },
    { key: 'words-emotion', title: '마음 들여다보기' },
    { key: 'development', title: '성장 들여다보기' },
    ...guidePages,
  ];

  const updateCurrentPage = (page: number) => {
    setCurrentPage((prevPage) => (prevPage === page ? prevPage : page));
  };

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.value = event.contentOffset.x;

      const nextPage = Math.round(event.contentOffset.x / pagerWidth);
      const boundedPage = Math.max(0, Math.min(nextPage, pages.length - 1));

      runOnJS(updateCurrentPage)(boundedPage);
    },
  });

  const handleMomentumEnd = (
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) => {
    const nextPage = Math.round(event.nativeEvent.contentOffset.x / pagerWidth);

    updateCurrentPage(nextPage);
  };
  const scrollToPage = (page: number) => {
    const targetPage = Math.max(0, Math.min(page, pages.length - 1));

    scrollViewRef.current?.scrollTo({
      animated: true,
      x: targetPage * pagerWidth,
      y: 0,
    });
  };
  const handlePreviousPagePress = () => {
    scrollToPage(currentPage - 1);
  };
  const handleNextPagePress = () => {
    scrollToPage(currentPage + 1);
  };

  return (
    <View className="w-full overflow-hidden" style={sectionSizeStyle}>
      <View className="absolute left-0 right-0" style={carouselPositionStyle}>
        <AnimatedScrollView
          ref={scrollViewRef}
          horizontal
          pagingEnabled
          bounces={false}
          className="w-full"
          contentContainerStyle={pageSizeStyle}
          decelerationRate="fast"
          disableIntervalMomentum
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          snapToAlignment="start"
          snapToInterval={pagerWidth}
          scrollEventThrottle={16}
          onScroll={onScroll}
          onMomentumScrollEnd={handleMomentumEnd}
        >
          <WeeklyReportPage
            index={0}
            pageHeight={pageHeight}
            pageSizeStyle={pageSizeStyle}
            pagerWidth={pagerWidth}
            reportCardWidth={reportCardWidth}
            currentPage={currentPage}
            scrollX={scrollX}
          >
            <WeeklyReportCover pageSizeStyle={pageSizeStyle} report={report} />
          </WeeklyReportPage>

          <WeeklyReportPage
            index={1}
            pageHeight={pageHeight}
            pageSizeStyle={pageSizeStyle}
            pagerWidth={pagerWidth}
            reportCardWidth={reportCardWidth}
            currentPage={currentPage}
            scrollX={scrollX}
          >
            <ReportPageShell
              pageSizeStyle={pageSizeStyle}
              title="마음 들여다보기"
              contentClassName="mt-1 flex-1"
            >
              <ScrollView
                className="-mx-1"
                contentContainerClassName="px-1 pb-4"
                showsVerticalScrollIndicator={false}
              >
                <View
                  className="overflow-visible rounded-3xl bg-white px-4 pb-7 pt-4"
                  style={REPORT_YELLOW_SHADOW_STYLE}
                >
                  <ReportContentSectionTitle
                    iconSource={REPORT_TABLE_OF_WORD_IMAGE}
                    iconStyle={TABLE_OF_WORD_ICON_STYLE}
                    title="아이가 자주 사용한 단어"
                    subtitle={
                      <WeeklyWordCountBadge
                        count={report.keywords.totalWordSpoken}
                      />
                    }
                  />
                  <View className="relative mt-1 min-h-32 overflow-visible rounded-3xl">
                    <Image
                      source={MASCOT_TEACHER_REPORT_IMAGE}
                      className="absolute"
                      resizeMode="contain"
                      style={WORD_CARD_MASCOT_IMAGE_STYLE}
                    />
                    <View className="relative z-10">
                      <WordCloud
                        words={
                          Array.isArray(report.keywords.topWords)
                            ? report.keywords.topWords
                            : []
                        }
                      />
                    </View>
                  </View>
                </View>

                <View
                  className="mt-8 rounded-3xl bg-white px-4 py-5"
                  style={REPORT_YELLOW_SHADOW_STYLE}
                >
                  <ReportContentSectionTitle
                    iconSource={REPORT_TABLE_OF_EMOTION_IMAGE}
                    iconStyle={TABLE_OF_EMOTION_ICON_STYLE}
                    title="이번 주 아이의 감정 TOP 3"
                    subtitle="모든 발화를 분석한 감정 점수예요"
                  />
                  <View className="mt-4 flex-row items-center">
                    <EmotionDonut scores={emotionScores} />
                    <View className="ml-5 flex-1 gap-2">
                      {emotionScores.slice(0, 3).map((emotion, index) => (
                        <View key={emotion.emotionName}>
                          <View className="mb-0 flex-row items-center">
                            <View className="flex-row items-center">
                              <View
                                className={`mr-2 h-3 w-3 rounded-full ${
                                  EMOTION_COLOR_CLASSES[
                                    index % EMOTION_COLOR_CLASSES.length
                                  ]
                                }`}
                              />
                              <Text className="font-nanumBold text-sm text-black">
                                {formatEmotionName(emotion.emotionName)}
                              </Text>
                            </View>
                          </View>
                          <View className="flex-row items-center">
                            <View className="flex-1">
                              <EmotionBar
                                color={
                                  EMOTION_COLORS[index % EMOTION_COLORS.length]
                                }
                                score={emotion.score}
                              />
                            </View>
                            <Text className="ml-3 min-w-10 -translate-x-2 text-right font-nanumBold text-sm text-black/50">
                              {formatEmotionPercent(emotion.score)}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>

                <EmotionSummaryStrip
                  lines={getSummaryLines(report.emotionState.emotionSummary)}
                />
                <View className="h-14" />
              </ScrollView>
            </ReportPageShell>
          </WeeklyReportPage>
          <WeeklyReportPage
            index={2}
            pageHeight={pageHeight}
            pageSizeStyle={pageSizeStyle}
            pagerWidth={pagerWidth}
            reportCardWidth={reportCardWidth}
            currentPage={currentPage}
            scrollX={scrollX}
          >
            <ReportPageShell
              pageSizeStyle={pageSizeStyle}
              title="성장 들여다보기"
              contentClassName="mt-1 flex-1"
            >
              <ScrollView
                className="-mx-1"
                contentContainerClassName="px-1 pb-20"
                showsVerticalScrollIndicator={false}
              >
                <DevelopmentBars report={report} />
                <DevelopmentSummaryCard
                  lines={getSummaryLines(
                    report.developmentStatus.developmentSummary,
                  )}
                />
              </ScrollView>
            </ReportPageShell>
          </WeeklyReportPage>

          {guidePages.map((page, pageIndex) => (
            <WeeklyReportPage
              key={page.key}
              index={pageIndex + 3}
              pageHeight={pageHeight}
              pageSizeStyle={pageSizeStyle}
              pagerWidth={pagerWidth}
              reportCardWidth={reportCardWidth}
              currentPage={currentPage}
              scrollX={scrollX}
            >
              <ReportPageShell pageSizeStyle={pageSizeStyle} title={page.title}>
                <ScrollView
                  className="-mx-1"
                  contentContainerClassName="px-1 pb-20"
                  showsVerticalScrollIndicator={false}
                >
                  {parentingSummary ? (
                    <GuideSummaryCard
                      lines={getSummaryLines(parentingSummary)}
                    />
                  ) : null}
                  {page.guide ? (
                    <View className={parentingSummary ? 'mt-5' : ''}>
                      <ParentingGuideCard guide={page.guide} />
                    </View>
                  ) : null}
                </ScrollView>
              </ReportPageShell>
            </WeeklyReportPage>
          ))}
        </AnimatedScrollView>
      </View>

      <View
        className="absolute left-0 right-0 flex-row items-center justify-center gap-2"
        style={paginationPositionStyle}
      >
        {pages.map((page, index) => (
          <View
            key={page.key}
            className={`h-2 rounded-full ${
              currentPage === index ? 'w-6 bg-primary' : 'w-2 bg-black/15'
            }`}
          />
        ))}
      </View>

      <View
        className="absolute flex-row items-center justify-between"
        style={navButtonPositionStyle}
      >
        {currentPage > 0 ? (
          <ReportPageNavButton
            direction="previous"
            onPress={handlePreviousPagePress}
          />
        ) : (
          <View className="h-14 w-14" />
        )}
        {currentPage < pages.length - 1 ? (
          <ReportPageNavButton direction="next" onPress={handleNextPagePress} />
        ) : (
          <View className="h-14 w-14" />
        )}
      </View>
    </View>
  );
}

function WeeklyReportCover({
  pageSizeStyle,
  report,
}: {
  pageSizeStyle: StyleProp<ViewStyle>;
  report: WeeklyReportDetail;
}) {
  return (
    <ImageBackground
      source={REPORT_COVER_BACKGROUND_IMAGE}
      className="overflow-hidden rounded-2xl shadow-sm"
      imageClassName="rounded-2xl"
      resizeMode="stretch"
      style={pageSizeStyle}
    >
      <ScrollView
        className="flex-1"
        contentContainerClassName="px-6 pt-7"
        contentContainerStyle={COVER_SCROLL_CONTENT_STYLE}
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center">
          <Image
            source={TEACHER_MASCOT_CARD_IMAGE}
            resizeMode="contain"
            style={COVER_MASCOT_CARD_STYLE}
          />
        </View>

        <View className="mt-6">
          <Text className="font-nanumExtraBold text-xl text-black/60">
            {formatPeriod(report.periodStartDate, report.periodEndDate)}
          </Text>
          <View className="mt-4 h-28 w-full overflow-visible">
            <Image
              source={REPORT_COVER_HIGHLIGHT_IMAGE}
              className="absolute"
              resizeMode="contain"
              style={COVER_TITLE_HIGHLIGHT_STYLE}
            />
            <Text
              className="absolute left-0 top-0 text-black"
              style={COVER_TITLE_TEXT_STYLE}
            >
              이번 주{'\n'}성장노트
            </Text>
          </View>
        </View>

        <View className="mt-7 flex-row gap-3">
          <CoverStatItem
            value={`${report.totalChatSessions}회`}
            variant="chat"
          />
          <CoverStatItem
            value={formatReportDurationSeconds(report.totalChatDurationSeconds)}
            variant="time"
          />
        </View>
      </ScrollView>
    </ImageBackground>
  );
}

function CoverStatItem({
  value,
  variant,
}: {
  value: string;
  variant: 'chat' | 'time';
}) {
  return (
    <View
      className="relative flex-1 overflow-visible"
      style={COVER_STAT_CARD_STYLE}
    >
      <Image
        source={COVER_STAT_IMAGE_BY_VARIANT[variant]}
        className="absolute h-full w-full"
        resizeMode="stretch"
      />
      <Text
        className="absolute text-2xl text-black"
        style={[
          COVER_STAT_VALUE_TEXT_STYLE,
          COVER_STAT_VALUE_POSITION_BY_VARIANT[variant],
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function ReportPageNavButton({
  direction,
  onPress,
}: {
  direction: 'previous' | 'next';
  onPress: () => void;
}) {
  const isPrevious = direction === 'previous';

  return (
    <Pressable
      accessibilityLabel="다음 리포트 페이지"
      accessibilityRole="button"
      className="h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm"
      hitSlop={8}
      onPress={onPress}
    >
      <Svg width={30} height={18} viewBox="0 0 30 18">
        <Path
          d={
            isPrevious
              ? 'M28 9 H5 M12 2 L5 9 L12 16'
              : 'M2 9 H25 M18 2 L25 9 L18 16'
          }
          stroke="#7EA7D7"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
    </Pressable>
  );
}

function WeeklyReportPage({
  children,
  currentPage,
  index,
  pageHeight,
  pageSizeStyle,
  pagerWidth,
  reportCardWidth,
  scrollX,
}: {
  children: ReactNode;
  currentPage: number;
  index: number;
  pageHeight: number;
  pageSizeStyle: StyleProp<ViewStyle>;
  pagerWidth: number;
  reportCardWidth: number;
  scrollX: SharedValue<number>;
}) {
  const shouldRenderContent = Math.abs(currentPage - index) <= 1;
  const animatedStyle = useAnimatedStyle(() => {
    const progress = scrollX.value / pagerWidth - index;

    return {
      height: pageHeight,
      width: pagerWidth,
      opacity: interpolate(
        progress,
        [-1, 0, 1],
        [0, 1, 0],
        Extrapolation.CLAMP,
      ),
    };
  });
  const reportCardStyle = useMemo<StyleProp<ViewStyle>>(
    () => [{ width: reportCardWidth }, pageSizeStyle],
    [pageSizeStyle, reportCardWidth],
  );

  return (
    <Animated.View
      className="items-center overflow-hidden"
      style={[pageSizeStyle, animatedStyle]}
    >
      <View style={reportCardStyle}>
        {shouldRenderContent ? children : null}
      </View>
    </Animated.View>
  );
}

function ReportPageShell({
  children,
  contentClassName = 'mt-1 flex-1',
  pageSizeStyle,
  title,
}: {
  children: ReactNode;
  contentClassName?: string;
  pageSizeStyle: StyleProp<ViewStyle>;
  title: string;
}) {
  return (
    <View
      className="overflow-hidden rounded-3xl bg-white px-5 pb-5 pt-5 shadow-sm"
      style={pageSizeStyle}
    >
      <ReportPageTitle title={title} />

      <View className={contentClassName}>{children}</View>
    </View>
  );
}

function ReportPageTitle({ title }: { title: string }) {
  return (
    <View className="mb-3 items-center">
      <View className="items-center">
        <View className="flex-row items-center justify-center gap-2">
          <Text className="text-xl">🌱</Text>
          <Text className="font-nanumExtraBold text-2xl text-black">
            {title}
          </Text>
          <Text className="text-xl">🌱</Text>
        </View>
        <View className="mt-3 h-1 w-40 rounded-full bg-primary/20">
          <View className="h-1 w-24 self-center rounded-full bg-primary" />
        </View>
      </View>
    </View>
  );
}

function ReportContentSectionTitle({
  iconStyle,
  iconSource,
  subtitle,
  title,
}: {
  iconStyle?: ImageStyle;
  iconSource: ImageSourcePropType;
  subtitle?: ReactNode;
  title: string;
}) {
  return (
    <View className="flex-row items-center">
      <Image source={iconSource} resizeMode="contain" style={iconStyle} />
      <View className="flex-1">
        <Text className="text-left font-nanumExtraBold text-lg text-black">
          {title}
        </Text>
        {typeof subtitle === 'string' ? (
          <Text className="mt-1 font-nanumBold text-sm text-black/50">
            {subtitle}
          </Text>
        ) : (
          subtitle
        )}
      </View>
    </View>
  );
}

function WeeklyWordCountBadge({ count }: { count: number }) {
  return (
    <Text className="mt-1 font-nanumBold text-sm text-black/50">
      이번 주 총{' '}
      <Text className="font-nanumExtraBold text-base text-info">{count}개</Text>
      의 단어를 사용했어요
    </Text>
  );
}
function EmotionSummaryStrip({ lines }: { lines: string[] }) {
  const summaryLines = lines.slice(0, 3);

  if (summaryLines.length === 0) {
    return null;
  }

  return (
    <View className="mt-5 rounded-3xl bg-background-yellow px-2 py-3 shadow-sm">
      <View className="flex-row items-stretch">
        {summaryLines.map((line, index) => (
          <View
            key={`${line}-${index}`}
            className="flex-1 flex-row items-stretch"
          >
            <View className="flex-1 px-1">
              <View className="relative min-h-28 items-center justify-end px-1 pb-1 pt-16">
                <Image
                  source={EMOTION_SUMMARY_IMAGE_BY_INDEX[index]}
                  className="absolute top-0 h-16 w-16"
                  resizeMode="contain"
                />
                <Text className="text-center font-nanumBold text-sm leading-6 text-black/80">
                  {line.replace(/^\d+\s*/, '')}
                </Text>
              </View>
            </View>
            {index < summaryLines.length - 1 ? (
              <View className="h-full w-px bg-black/10" />
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function GuideSummaryCard({ lines }: { lines: string[] }) {
  if (lines.length === 0) {
    return null;
  }

  return (
    <View
      className="relative overflow-visible rounded-3xl px-5 py-5"
      style={{ backgroundColor: 'rgba(255, 247, 219, 0.76)' }}
    >
      <Image
        source={MASCOT_FIRE_WAVE_IMAGE}
        className="absolute"
        resizeMode="contain"
        style={GUIDE_SUMMARY_FIRE_IMAGE_STYLE}
      />
      <Image
        source={BEAR_BOOK_IMAGE}
        className="absolute"
        resizeMode="contain"
        style={GUIDE_SUMMARY_BEAR_BOOK_IMAGE_STYLE}
      />
      <View className="mb-2 ml-12 flex-row items-center">
        <Text className="font-nanumExtraBold text-lg text-black">
          가이드 요약
        </Text>
      </View>

      <View className="-mt-1 ml-11 -translate-x-px">
        {lines.slice(0, 3).map((line, index) => (
          <View
            key={`${line}-${index}`}
            className={
              index === 0 ? 'flex-row items-start' : 'mt-1 flex-row items-start'
            }
          >
            <View className="mr-3 mt-2 h-2 w-2 rounded-full bg-[#F4CF4D]" />
            <Text className="flex-1 font-nanumBold text-sm leading-5 text-black/70">
              {line.replace(/^\d+\s*/, '')}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ParentingGuideCard({ guide }: ParentingGuideCardProps) {
  const content = normalizeGuideContent(guide.content);
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const isEducationGuide = guide.category === 'EDUCATION';

  const solutionDescription = isEducationGuide
    ? '아이의 성장을 돕는 교육 방법을 추천해드려요'
    : '상황에 맞는 대화 방법을 추천해드려요';
  const solutionTitle = isEducationGuide ? '놀이 한 스푼' : '대화 한 스푼';
  const solutionIcon = isEducationGuide
    ? REPORT_TABLE_OF_TOY_IMAGE
    : REPORT_TABLE_OF_CONVERSATION_IMAGE;
  const solutionIconStyle = isEducationGuide
    ? TABLE_OF_TOY_ICON_STYLE
    : TABLE_OF_CONVERSATION_ICON_STYLE;
  const guideTone = isEducationGuide
    ? {
        dotColor: '#A78BFA',
        iconColor: '#8B6ED8',
        observationBackgroundColor: '#F3ECFF',
        stepBackgroundColor: '#FAF7FF',
        shadowStyle: REPORT_PURPLE_SHADOW_STYLE,
        textColor: '#7C5DD6',
      }
    : {
        dotColor: '#5BC7EC',
        iconColor: '#5C83D8',
        observationBackgroundColor: '#EAF8FD',
        stepBackgroundColor: '#F5FCFE',
        shadowStyle: REPORT_BLUE_SHADOW_STYLE,
        textColor: '#3F6FCF',
      };

  const toggleStep = (stepNumber: number) => {
    setExpandedStep((prev) => (prev === stepNumber ? null : stepNumber));
  };

  return (
    <View className="rounded-3xl bg-white p-5" style={guideTone.shadowStyle}>
      <View className="mb-5 flex-row items-center">
        <Image
          source={solutionIcon}
          resizeMode="contain"
          style={solutionIconStyle}
        />
        <View className="flex-1">
          <Text className="font-nanumExtraBold text-[17px] text-black">
            {solutionTitle}
          </Text>
          <Text className="mt-1 font-nanumBold text-xs text-black/45">
            {solutionDescription}
          </Text>
        </View>
      </View>

      {content.observation ? (
        <View
          className="mb-3 rounded-2xl px-4 py-3.5"
          style={{ backgroundColor: guideTone.observationBackgroundColor }}
        >
          <View className="mb-2 flex-row items-center">
            <GuideObservationEyeIcon color={guideTone.iconColor} />
            <Text
              className="ml-2 font-nanumExtraBold text-sm"
              style={{ color: guideTone.textColor }}
            >
              관찰된 모습
            </Text>
          </View>
          <GuideObservationLines
            dotColor={guideTone.dotColor}
            lines={getSummaryLines(content.observation)}
          />
        </View>
      ) : null}

      {content.guides.length > 0 ? (
        <View className="gap-3 px-1">
          {content.guides.map((step) => {
            const isExpanded = expandedStep === step.step;
            return (
              <View
                key={`${guide.category}-${step.step}-${step.title}`}
                className="overflow-hidden rounded-2xl bg-white shadow-sm"
              >
                <Pressable
                  onPress={() => toggleStep(step.step)}
                  className="flex-row items-center px-4 py-4"
                >
                  <View
                    className="mr-3 h-6 w-6 items-center justify-center rounded-full"
                    style={{ backgroundColor: guideTone.dotColor }}
                  >
                    <Text className="font-nanumExtraBold text-xs text-white">
                      {step.step}
                    </Text>
                  </View>
                  <View className="flex-1 flex-row flex-wrap items-center gap-x-2 gap-y-1">
                    <Text className="font-nanumExtraBold text-[15px] text-black">
                      {step.title}
                    </Text>
                  </View>
                  <View className="ml-2">
                    <GuideToggleIcon expanded={isExpanded} />
                  </View>
                </Pressable>

                {isExpanded ? (
                  <View
                    className="gap-3 border-t border-black/5 px-5 pb-5 pt-4"
                    style={{ backgroundColor: guideTone.stepBackgroundColor }}
                  >
                    {step.details.map((detail, detailIndex) => {
                      const { label, body } = splitDetail(detail);

                      return (
                        <View
                          key={`${step.step}-${detailIndex}-${detail}`}
                          className="flex-row"
                        >
                          <Text
                            className="mr-3 w-5 font-nanumExtraBold text-sm leading-5"
                            style={{ color: guideTone.textColor }}
                          >
                            {detailIndex + 1}.
                          </Text>
                          <View className="flex-1">
                            {label ? (
                              <Text className="font-nanumExtraBold text-sm leading-5 text-black/75">
                                {label}
                              </Text>
                            ) : null}
                            <Text className="mt-0.5 font-nanumBold text-xs leading-5 text-black/50">
                              {body}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

function GuideObservationEyeIcon({ color }: { color: string }) {
  return (
    <Svg width={22} height={16} viewBox="0 0 22 16">
      <Path
        d="M2 8C4.2 4.6 7.2 3 11 3s6.8 1.6 9 5c-2.2 3.4-5.2 5-9 5S4.2 11.4 2 8Z"
        fill={color}
        opacity={0.95}
      />
      <Circle cx="11" cy="8" r="3.2" fill="#FFFFFF" />
      <Circle cx="11" cy="8" r="1.8" fill={color} />
    </Svg>
  );
}

function GuideObservationLines({
  dotColor,
  lines,
}: {
  dotColor: string;
  lines: string[];
}) {
  if (lines.length === 0) {
    return null;
  }

  return (
    <View className="gap-2">
      {lines.map((line, index) => (
        <View key={`${line}-${index}`} className="flex-row items-start">
          <View
            className="mr-3 mt-2 h-2 w-2 rounded-full"
            style={{ backgroundColor: dotColor }}
          />
          <Text className="flex-1 font-nanumBold text-sm leading-6 text-black/80">
            {line.replace(/^\d+\s*/, '')}
          </Text>
        </View>
      ))}
    </View>
  );
}

function GuideToggleIcon({ expanded }: { expanded: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      <Path
        d={expanded ? 'M4 11.5 9 6l5 5.5Z' : 'M4 6.5 9 12l5-5.5Z'}
        fill="#9CA3AF"
      />
    </Svg>
  );
}

function EmotionDonut({ scores }: EmotionDonutProps) {
  const validScores = scores.filter((score) => Number.isFinite(score.score));
  const radius = 40;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <Svg width={112} height={112} viewBox="0 0 112 112">
      <Circle
        cx="56"
        cy="56"
        r={radius}
        stroke="#EAEAEB"
        strokeWidth={strokeWidth}
        fill="none"
      />
      <G rotation="-90" origin="56, 56">
        {validScores.map((score, index) => {
          const dashLength = circumference * score.score;
          const dashOffset = -offset;
          offset += dashLength;

          return (
            <Circle
              key={score.emotionName}
              cx="56"
              cy="56"
              r={radius}
              stroke={EMOTION_COLORS[index % EMOTION_COLORS.length]}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLength} ${circumference - dashLength}`}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
              fill="none"
            />
          );
        })}
      </G>
      <G x={36} y={36}>
        <Circle cx="13" cy="16" r="2.5" fill="#555555" />
        <Circle cx="27" cy="16" r="2.5" fill="#555555" />
        <Circle cx="9" cy="21" r="3.5" fill="#FF859F" opacity="0.3" />
        <Circle cx="31" cy="21" r="3.5" fill="#FF859F" opacity="0.3" />
        <Path
          d="M14 23 Q20 29 26 23"
          stroke="#555555"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
      </G>
    </Svg>
  );
}

function EmotionBar({ color, score }: EmotionBarProps) {
  const normalizedScore = Number.isFinite(score) ? score : 0;
  const width = Math.max(8, Math.round(normalizedScore * 140));

  return (
    <Svg width="100%" height={8} viewBox="0 0 140 8">
      <Rect width="140" height="8" rx="4" fill="#EAEAEB" />
      <Rect width={width} height={8} rx="4" fill={color} />
    </Svg>
  );
}

function DevelopmentBars({ report }: DevelopmentBarsProps) {
  const {
    mluScore,
    mluPeerAvgScore,
    sentenceCompletenessPct,
    contextUnderstandingScore,
  } = report.developmentStatus;

  const formatMlu = (val: number) => (val >= 10 ? '10+' : val.toFixed(1));
  const mluPercent = Math.min(100, (mluScore / 10) * 100);
  const peerAverageValue =
    typeof mluPeerAvgScore === 'number' && Number.isFinite(mluPeerAvgScore)
      ? formatMlu(Number(mluPeerAvgScore))
      : null;

  return (
    <View className="relative gap-5 pt-1">
      <View
        className="rounded-3xl bg-white px-5 py-5"
        style={REPORT_YELLOW_SHADOW_STYLE}
      >
        <View className="flex-row items-start">
          <View className="mr-3">
            <Image
              source={REPORT_TABLE_OF_EXPRESSION_IMAGE}
              resizeMode="contain"
              style={TABLE_OF_EXPRESSION_ICON_STYLE}
            />
          </View>
          <View className="flex-1">
            <View className="flex-row items-center">
              <Text className="font-nanumExtraBold text-lg text-black">
                표현력 지수 (MLU)
              </Text>
            </View>
            <Text className="mt-1 font-nanumBold text-xs leading-5 text-black/50">
              한 번 말할 때 평균적으로 사용하는 단어의 개수
            </Text>
          </View>
        </View>

        <View>
          <View className="mb-4">
            <DevelopmentMluGauge percent={mluPercent} />
            <View className="mt-2 flex-row justify-between">
              {['0', '2.5', '5.0', '7.5', '10+'].map((tick) => (
                <Text
                  key={tick}
                  className="font-nanumBold text-xs text-black/40"
                >
                  {tick}
                </Text>
              ))}
            </View>
          </View>

          <View className="rounded-2xl bg-button-blue/10 px-4 py-3">
            <View className="flex-row items-end justify-center">
              <Text className="font-nanumExtraBold text-5xl text-button-blue">
                {formatMlu(mluScore)}
              </Text>
              <Text className="mb-1 ml-1 font-nanumExtraBold text-xl text-button-blue">
                개
              </Text>
              <Text className="mx-3 mb-1 font-nanumExtraBold text-2xl text-black/25">
                /
              </Text>
              <Text className="mb-0.5 font-nanumExtraBold text-3xl text-black/55">
                {peerAverageValue ?? '-'}
              </Text>
              <Text className="mb-1 ml-1 font-nanumExtraBold text-lg text-black/45">
                개
              </Text>
            </View>
            <Text className="mt-1 text-center font-nanumBold text-xs text-black/45">
              아이 표현력 / 또래 평균
            </Text>
          </View>
        </View>
      </View>

      <DevelopmentLanguageMetricsCard
        contextPercent={contextUnderstandingScore}
        sentencePercent={sentenceCompletenessPct}
      />
    </View>
  );
}

function DevelopmentMluGauge({ percent }: { percent: number }) {
  const normalizedPercent = Math.max(0, Math.min(100, percent));
  const gaugeWidth = Math.max(2, Math.round(normalizedPercent * 3));

  return (
    <View className="relative h-12 justify-end">
      <Svg width="100%" height={15} viewBox="0 0 300 15">
        <Defs>
          <LinearGradient id="mluGaugeGradient" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#6D8DF4" />
            <Stop offset="0.58" stopColor="#61C7F3" />
            <Stop offset="1" stopColor="#9AD867" />
          </LinearGradient>
        </Defs>
        <Rect width="300" height="15" rx="7.5" fill="#EAEAEB" />
        <Rect
          width={gaugeWidth}
          height="15"
          rx="7.5"
          fill="url(#mluGaugeGradient)"
        />
      </Svg>
      <Image
        source={REPORT_BEAR_PIN_IMAGE}
        className="absolute top-0 h-10 w-9"
        resizeMode="contain"
        style={{
          left: `${normalizedPercent}%`,
          transform: [{ translateX: -18 }],
        }}
      />
    </View>
  );
}

function DevelopmentLanguageMetricsCard({
  contextPercent,
  sentencePercent,
}: {
  contextPercent: number;
  sentencePercent: number;
}) {
  return (
    <View
      className="relative overflow-visible rounded-3xl bg-white px-4 py-5"
      style={REPORT_YELLOW_SHADOW_STYLE}
    >
      <View className="flex-row">
        <DevelopmentLanguageMetricPane
          accentHex="#A7DD63"
          description="대화 중 문법적으로 완전한 형태의 문장을 구사한 비율"
          percent={sentencePercent}
          title="문장 완성도"
        />

        <View className="mx-3 w-px bg-black/10" />

        <DevelopmentLanguageMetricPane
          accentHex="#F4CF4D"
          description="질문의 흐름과 상황을 이해하고 반응한 정도"
          percent={contextPercent}
          title="맥락 이해도"
        />
      </View>
    </View>
  );
}

function DevelopmentLanguageMetricPane({
  accentHex,
  description,
  percent,
  title,
}: {
  accentHex: string;
  description: string;
  percent: number;
  title: string;
}) {
  const [showDescription, setShowDescription] = useState(false);
  const feedback = getDevelopmentScoreFeedback(
    percent,
    title === '문장 완성도' ? 'sentence' : 'context',
  );
  const isSentenceMetric = title === '문장 완성도';
  const feedbackBoxStyle = {
    backgroundColor: isSentenceMetric
      ? 'rgba(167, 221, 99, 0.18)'
      : 'rgba(244, 207, 77, 0.2)',
  } as const;
  const feedbackTextStyle = {
    color: isSentenceMetric ? '#6EB934' : '#D29B00',
  } as const;

  useEffect(() => {
    if (!showDescription) {
      return;
    }

    const timer = setTimeout(() => {
      setShowDescription(false);
    }, 3000);

    return () => clearTimeout(timer);
  }, [showDescription]);

  return (
    <View className="relative flex-1 items-center">
      {showDescription ? (
        <View className="absolute -top-16 left-0 z-20 w-40 rounded-3xl bg-white px-4 py-3 shadow-sm">
          <View className="mb-1 flex-row items-center">
            <Text className="flex-1 font-nanumExtraBold text-sm text-black">
              {title}
            </Text>
            <Pressable
              accessibilityLabel="설명 닫기"
              accessibilityRole="button"
              className="h-6 w-6 items-center justify-center rounded-full bg-background-gray"
              hitSlop={6}
              onPress={() => setShowDescription(false)}
            >
              <Text className="font-nanumExtraBold text-xs text-black/45">
                ×
              </Text>
            </Pressable>
          </View>
          <Text className="font-nanumBold text-xs leading-5 text-black/60">
            {description}
          </Text>
          <View className="absolute -bottom-2 left-10 h-4 w-4 rotate-45 bg-white" />
        </View>
      ) : null}
      <View className="w-full">
        <View className="mb-2 flex-row items-center">
          <Text className="flex-1 font-nanumExtraBold text-base text-black">
            {title}
          </Text>
          <Pressable
            accessibilityLabel={`${title} 설명 보기`}
            accessibilityRole="button"
            className="h-6 w-6 items-center justify-center rounded-full bg-background-gray"
            hitSlop={6}
            onPress={() => setShowDescription(true)}
          >
            <Text className="font-nanumExtraBold text-xs text-black/45">?</Text>
          </Pressable>
        </View>
      </View>

      <View className="mt-3">
        <DevelopmentPercentDonut accentHex={accentHex} percent={percent} />
      </View>

      <View
        className="mt-3 min-h-12 w-full rounded-2xl px-3 py-2"
        style={feedbackBoxStyle}
      >
        <Text
          className="text-center font-nanumBold text-xs leading-5"
          style={feedbackTextStyle}
        >
          {feedback}
        </Text>
      </View>
    </View>
  );
}

function DevelopmentPercentDonut({
  accentHex,
  percent,
}: {
  accentHex: string;
  percent: number;
}) {
  const normalizedPercent = Math.max(0, Math.min(100, percent));
  const radius = 34;
  const strokeWidth = 10;
  const circumference = 2 * Math.PI * radius;
  const dashLength = (circumference * normalizedPercent) / 100;
  const [integerPart, decimalPart = '0'] = normalizedPercent
    .toFixed(1)
    .split('.');

  return (
    <View className="items-center justify-center">
      <Svg width={104} height={104} viewBox="0 0 104 104">
        <Circle
          cx="52"
          cy="52"
          r={radius}
          stroke="#ECECEC"
          strokeWidth={strokeWidth}
          fill="none"
        />
        <G rotation="-90" origin="52, 52">
          <Circle
            cx="52"
            cy="52"
            r={radius}
            stroke={accentHex}
            strokeWidth={strokeWidth}
            strokeDasharray={`${dashLength} ${circumference - dashLength}`}
            strokeLinecap="round"
            fill="none"
          />
        </G>
      </Svg>
      <View className="absolute flex-row items-end">
        <Text
          className="font-nanumExtraBold text-2xl"
          style={{ color: accentHex }}
        >
          {integerPart}.
        </Text>
        <Text
          className="mb-0.5 font-nanumExtraBold text-base"
          style={{ color: accentHex }}
        >
          {decimalPart}%
        </Text>
      </View>
    </View>
  );
}

function getDevelopmentScoreFeedback(
  percent: number,
  type: 'sentence' | 'context',
) {
  const score = Math.max(0, Math.min(100, percent));

  if (type === 'sentence') {
    if (score >= 90) {
      return '정확한 의도로 문장을 완성했어요.';
    }
    if (score >= 75) {
      return '완전한 문장이 안정적으로 늘고 있어요.';
    }
    if (score >= 60) {
      return '주어와 서술어를 맞추는 연습이 필요해요.';
    }
    return '짧은 문장을 함께 완성해보면 좋아요.';
  }

  if (score >= 90) {
    return '질문에 간결하지만 적절히 답했어요.';
  }
  if (score >= 75) {
    return '질문 흐름을 따라가며 반응하고 있어요.';
  }
  if (score >= 60) {
    return '질문을 한 번 더 풀어 말하면 도움이 돼요.';
  }
  return '짧고 분명한 질문부터 확인해보면 좋아요.';
}

function DevelopmentSummaryCard({ lines }: { lines: string[] }) {
  if (lines.length === 0) {
    return null;
  }

  return (
    <View
      className="relative mt-5 overflow-hidden rounded-3xl px-5 pb-8 pt-4"
      style={{ backgroundColor: 'rgba(248, 244, 255, 0.9)' }}
    >
      <View className="mb-3 flex-row items-center">
        <View className="mr-2">
          <Image
            source={REPORT_TABLE_OF_GROWTH_IMAGE}
            resizeMode="contain"
            style={TABLE_OF_GROWTH_ICON_STYLE}
          />
        </View>
        <Text className="font-nanumExtraBold text-lg text-[#5E4BA8]">
          이번 주 성장 요약
        </Text>
      </View>
      {lines.slice(0, 3).map((line, index) => (
        <View
          key={`${line}-${index}`}
          className={index === 0 ? 'flex-row' : 'mt-2 flex-row'}
        >
          <View
            className="mr-3 h-5 w-5 items-center justify-center rounded-full"
            style={{ backgroundColor: '#8B6ED8' }}
          >
            <Text className="font-nanumExtraBold text-[10px] text-white">
              {index + 1}
            </Text>
          </View>
          <Text className="flex-1 font-nanumBold text-sm leading-5 text-[#4E3A93]">
            {line.replace(/^\d+\s*/, '')}
          </Text>
        </View>
      ))}
      <View className="h-14" />
      <Image
        source={HAPPY_BBAEKKOM_IMAGE}
        className="absolute"
        resizeMode="contain"
        style={DEVELOPMENT_HAPPY_BBAEKKOM_IMAGE_STYLE}
      />
    </View>
  );
}

function formatPeriod(start: string, end: string) {
  return `${start.replace(/-/g, '.')} - ${end.replace(/-/g, '.')}`;
}

function formatEmotionPercent(score: number) {
  return `${Math.round(score * 100)}%`;
}

function getGuideLabel(category: string) {
  if (category === 'COMMUNICATION') {
    return '대화';
  }

  if (category === 'EDUCATION') {
    return '교육';
  }

  return '가이드';
}

function getSummaryText(value: unknown) {
  if (typeof value === 'string') {
    return value;
  }

  if (isSummaryObject(value)) {
    return (
      value.observation ??
      value.guides?.map(getGuideDescription).join('\n') ??
      ''
    );
  }

  return '';
}

function isSummaryObject(
  value: unknown,
): value is { observation?: string; guides?: unknown[] } {
  return Boolean(value && typeof value === 'object');
}

function normalizeGuideContent(
  content: ParentingGuide['content'] | null | undefined,
) {
  if (typeof content === 'string') {
    return {
      observation: content,
      guides: [],
    };
  }

  if (!content || typeof content !== 'object') {
    return {
      observation: '',
      guides: [],
    };
  }

  return {
    observation:
      typeof content.observation === 'string' ? content.observation : '',
    guides: Array.isArray(content.guides)
      ? content.guides.map(normalizeGuideStep)
      : [],
  };
}

function normalizeGuideStep(
  step: ParentingGuideStep | Record<string, unknown>,
): ParentingGuideStep {
  return {
    step: Number.isFinite(Number(step.step)) ? Number(step.step) : 0,
    title: typeof step.title === 'string' ? step.title : '',
    details: Array.isArray(step.details)
      ? step.details.filter(
          (detail): detail is string => typeof detail === 'string',
        )
      : [],
  };
}

function getGuideDescription(guide: unknown) {
  if (typeof guide === 'string') {
    return guide;
  }

  if (guide && typeof guide === 'object') {
    const guideRecord = guide as Record<string, unknown>;

    if (Array.isArray(guideRecord.details)) {
      return guideRecord.details
        .filter((detail): detail is string => typeof detail === 'string')
        .join('\n');
    }
  }

  return '';
}

function getSummaryLines(value: unknown) {
  return getSummaryText(value)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitDetail(detail: string) {
  const separatorIndex = detail.indexOf(':');

  if (separatorIndex < 0) {
    return {
      label: '',
      body: detail,
    };
  }

  return {
    label: detail.slice(0, separatorIndex).trim(),
    body: detail.slice(separatorIndex + 1).trim(),
  };
}

export default WeeklyReportSection;

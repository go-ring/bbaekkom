import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import ReportCalendar from '../../components/report/ReportCalendar';
import ReportListSection from '../../components/report/ReportListSection';
import { ReportOverviewLoadingSkeleton } from '../../components/report/ReportLoadingSkeleton';
import ReportStateCard from '../../components/report/ReportStateCard';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import { useDailyReports } from '../../hooks/report/useDailyReports';
import { useReportCalendar } from '../../hooks/report/useReportCalendar';
import { getReportErrorMessage } from '../../utils/report/getReportErrorMessage';
import type {
  DailyReports,
  ReportCalendar as ReportCalendarType,
  ReportScreenProps,
} from '../../types/report';
import type { ProfileColorTone } from '../../types/mypage';

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);

function ReportScreen({
  selectedDate,
  visibleMonth,
  onChangeSelectedDate,
  onChangeVisibleMonth,
  onChatReportPress,
  onWeeklyReportPress,
}: ReportScreenProps) {
  const calendarOpacity = useSharedValue(0);
  const calendarTranslateY = useSharedValue(16);
  const listOpacity = useSharedValue(0);
  const listTranslateY = useSharedValue(14);
  const hasAnimatedListOnMount = useRef(false);
  const selectedProfileQuery = useSelectedProfile();
  const profileId = selectedProfileQuery.selectedProfileId;
  const profileColorTone = useMemo(() => {
    const profiles = selectedProfileQuery.data ?? [];
    const profileIndex = profiles.findIndex(
      (profile) => profile.profileId === profileId,
    );

    return getCardTone(profileIndex >= 0 ? profileIndex : 0);
  }, [profileId, selectedProfileQuery.data]);

  const calendarQuery = useReportCalendar({
    profileId,
    year: visibleMonth.year,
    month: visibleMonth.month,
  });

  const calendar = normalizeCalendar(calendarQuery.data);

  useEffect(() => {
    if (!calendar) {
      return;
    }

    const hasSelectedDate = calendar.days.some(
      (day) => day.date === selectedDate,
    );

    if (!hasSelectedDate && calendar.days[0]) {
      onChangeSelectedDate(calendar.days[0].date);
    }
  }, [calendar, onChangeSelectedDate, selectedDate]);

  const dailyQuery = useDailyReports({
    profileId,
    date: selectedDate,
  });

  const dailyReport = normalizeDailyReport(dailyQuery.data, selectedDate);

  useEffect(() => {
    calendarOpacity.value = withTiming(1, { duration: 520 });
    calendarTranslateY.value = withTiming(0, {
      duration: 520,
      easing: Easing.out(Easing.quad),
    });
  }, [calendarOpacity, calendarTranslateY]);

  useEffect(() => {
    const delay = hasAnimatedListOnMount.current ? 0 : 110;

    hasAnimatedListOnMount.current = true;
    listOpacity.value = 0;
    listTranslateY.value = 14;
    listOpacity.value = withDelay(delay, withTiming(1, { duration: 520 }));
    listTranslateY.value = withDelay(
      delay,
      withTiming(0, {
        duration: 560,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [listOpacity, listTranslateY, selectedDate]);

  const calendarAnimatedStyle = useAnimatedStyle(() => ({
    opacity: calendarOpacity.value,
    transform: [{ translateY: calendarTranslateY.value }],
  }));

  const listAnimatedStyle = useAnimatedStyle(() => ({
    opacity: listOpacity.value,
    transform: [{ translateY: listTranslateY.value }],
  }));

  const handleChangeMonth = (offset: number) => {
    const nextDate = new Date(
      visibleMonth.year,
      visibleMonth.month - 1 + offset,
      1,
    );
    const nextYear = nextDate.getFullYear();
    const nextMonth = nextDate.getMonth() + 1;

    onChangeSelectedDate(
      `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`,
    );
    onChangeVisibleMonth({
      year: nextYear,
      month: nextMonth,
    });
  };

  return (
    <View className="flex-1 bg-background-base">
      <AnimatedScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
      >
        <View className="px-6 pb-8 pt-12">
          {selectedProfileQuery.isLoading ? (
            <ReportOverviewLoadingSkeleton />
          ) : selectedProfileQuery.isError ? (
            <ReportStateCard
              title="프로필을 불러오지 못했어요"
              description={getReportErrorMessage(selectedProfileQuery.error)}
              tone="error"
            />
          ) : !profileId ? (
            <ReportStateCard
              title="선택된 프로필이 없어요"
              description="자녀 프로필을 먼저 선택한 뒤 리포트를 확인해 주세요."
              tone="error"
            />
          ) : calendarQuery.isLoading ? (
            <ReportOverviewLoadingSkeleton />
          ) : calendarQuery.isError ? (
            <ReportStateCard
              title="리포트를 불러오지 못했어요"
              description={getReportErrorMessage(calendarQuery.error)}
              tone="error"
            />
          ) : !calendar ? (
            <ReportStateCard
              title="달력 정보를 표시할 수 없어요"
              description="월별 리포트 응답 형식이 올바르지 않아요."
              tone="error"
            />
          ) : (
            <>
              <Animated.View style={calendarAnimatedStyle}>
                <ReportCalendar
                  days={calendar.days}
                  month={calendar.month}
                  selectedDate={selectedDate}
                  year={calendar.year}
                  onChangeMonth={handleChangeMonth}
                  onSelectDate={onChangeSelectedDate}
                />
              </Animated.View>

              <Animated.View style={listAnimatedStyle}>
                {dailyQuery.isLoading ? (
                  <ReportListSection
                    report={dailyReport}
                    status="loading"
                    profileColorTone={profileColorTone}
                    profileName={selectedProfileQuery.selectedProfile?.name}
                    onChatReportPress={onChatReportPress}
                    onWeeklyReportPress={onWeeklyReportPress}
                  />
                ) : dailyQuery.isError ? (
                  <ReportStateCard
                    title="날짜별 리포트를 불러오지 못했어요"
                    description={getReportErrorMessage(dailyQuery.error)}
                    tone="error"
                  />
                ) : (
                  <ReportListSection
                    report={dailyReport}
                    profileColorTone={profileColorTone}
                    profileName={selectedProfileQuery.selectedProfile?.name}
                    onChatReportPress={onChatReportPress}
                    onWeeklyReportPress={onWeeklyReportPress}
                  />
                )}
              </Animated.View>
            </>
          )}
        </View>
      </AnimatedScrollView>
    </View>
  );
}

function normalizeCalendar(
  calendar: ReportCalendarType | null | undefined,
): ReportCalendarType | null {
  if (!calendar || !Array.isArray(calendar.days)) {
    return null;
  }

  return {
    year: calendar.year,
    month: calendar.month,
    days: calendar.days.map((day) => ({
      date: day.date,
      dailyReportCount: day.dailyReportCount ?? 0,
      dailyChatSessionIds: Array.isArray(day.dailyChatSessionIds)
        ? day.dailyChatSessionIds
        : [],
      weeklyReportId: day.weeklyReportId ?? null,
    })),
  };
}

function normalizeDailyReport(
  report: DailyReports | null | undefined,
  date: string,
): DailyReports {
  if (!report) {
    return {
      date,
      dailyReports: [],
      weeklyReport: null,
    };
  }

  return {
    date: report.date ?? date,
    dailyReports: Array.isArray(report.dailyReports) ? report.dailyReports : [],
    weeklyReport: report.weeklyReport ?? null,
  };
}

function getCardTone(index: number): ProfileColorTone {
  const tones: ProfileColorTone[] = ['blue', 'yellow', 'pink', 'green'];

  return tones[index % tones.length];
}

export default ReportScreen;

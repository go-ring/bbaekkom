import { useState } from 'react';
import { View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import DetailHeader from '../../components/common/DetailHeader';
import { WeeklyReportLoadingSkeleton } from '../../components/report/ReportLoadingSkeleton';
import ReportStateCard from '../../components/report/ReportStateCard';
import WeeklyReportSection from '../../components/report/WeeklyReportSection';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import { useWeeklyReport } from '../../hooks/report/useWeeklyReport';
import { getReportErrorMessage } from '../../utils/report/getReportErrorMessage';
import type {
  WeeklyReportDetail,
  WeeklyReportDetailScreenProps,
} from '../../types/report';

function WeeklyReportDetailScreen({
  reportId,
  onBack,
}: WeeklyReportDetailScreenProps) {
  const [contentHeight, setContentHeight] = useState(0);
  const selectedProfileQuery = useSelectedProfile();
  const profileId = selectedProfileQuery.selectedProfileId;
  const weeklyQuery = useWeeklyReport({
    profileId,
    reportId,
  });
  const report = normalizeWeeklyReport(weeklyQuery.data);
  const childName =
    report?.name || selectedProfileQuery.selectedProfile?.name || '우리 아이';

  const handleContentLayout = (event: LayoutChangeEvent) => {
    const nextHeight = Math.round(event.nativeEvent.layout.height);

    setContentHeight((prevHeight) =>
      prevHeight === nextHeight ? prevHeight : nextHeight,
    );
  };

  return (
    <View className="flex-1 bg-background-base">
      <DetailHeader title={`${childName}의 성장노트`} onBack={onBack} />
      <View
        className="flex-1 items-center justify-center"
        onLayout={handleContentLayout}
      >
        <View className="w-full">
          {selectedProfileQuery.isLoading ? (
            <WeeklyReportLoadingSkeleton availableHeight={contentHeight} />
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
          ) : !reportId ? (
            <ReportStateCard
              title="주간 리포트를 찾을 수 없어요"
              description="선택한 리포트 정보가 올바르지 않아요."
              tone="error"
            />
          ) : weeklyQuery.isLoading ? (
            <WeeklyReportLoadingSkeleton availableHeight={contentHeight} />
          ) : weeklyQuery.isError ? (
            <ReportStateCard
              title="주간 리포트를 불러오지 못했어요"
              description={getReportErrorMessage(weeklyQuery.error)}
              tone="error"
            />
          ) : report ? (
            <WeeklyReportSection
              availableHeight={contentHeight}
              report={report}
            />
          ) : (
            <ReportStateCard
              title="주간 리포트가 없어요"
              description="해당 기간에 생성된 주간 리포트를 찾을 수 없어요."
            />
          )}
        </View>
      </View>
    </View>
  );
}

function normalizeWeeklyReport(
  report: WeeklyReportDetail | null | undefined,
): WeeklyReportDetail | null {
  if (!report) {
    return null;
  }

  return {
    ...report,
    profileId: report.profileId ?? 0,
    name: report.name ?? '',
    birthDate: report.birthDate ?? '',
    gender: report.gender ?? null,
    reportId: report.reportId ?? 0,
    periodStartDate: report.periodStartDate ?? '',
    periodEndDate: report.periodEndDate ?? '',
    totalChatSessions: report.totalChatSessions ?? 0,
    totalChatDurationSeconds: report.totalChatDurationSeconds ?? 0,
    daysAfterBirth: report.daysAfterBirth ?? 0,
    developmentLevelSnapshot: report.developmentLevelSnapshot ?? 0,
    createdAt: report.createdAt ?? '',
    keywords: {
      ...report.keywords,
      totalWordSpoken: report.keywords?.totalWordSpoken ?? 0,
      topWords: Array.isArray(report.keywords?.topWords)
        ? report.keywords.topWords
        : [],
    },
    parentingRecommendation: {
      ...report.parentingRecommendation,
      parentingGuides: Array.isArray(
        report.parentingRecommendation?.parentingGuides,
      )
        ? report.parentingRecommendation.parentingGuides
        : [],
      parentingRecommendationSummary:
        report.parentingRecommendation?.parentingRecommendationSummary ?? '',
    },
    emotionState: {
      ...report.emotionState,
      emotionScores: Array.isArray(report.emotionState?.emotionScores)
        ? report.emotionState.emotionScores
        : [],
      emotionSummary: report.emotionState?.emotionSummary ?? '',
    },
    developmentStatus: {
      ...report.developmentStatus,
      mluScore: report.developmentStatus?.mluScore ?? 0,
      mluPeerAvgScore: report.developmentStatus?.mluPeerAvgScore ?? null,
      sentenceCompletenessPct:
        report.developmentStatus?.sentenceCompletenessPct ?? 0,
      contextUnderstandingScore:
        report.developmentStatus?.contextUnderstandingScore ?? 0,
      developmentSummary: report.developmentStatus?.developmentSummary ?? '',
    },
  };
}

export default WeeklyReportDetailScreen;

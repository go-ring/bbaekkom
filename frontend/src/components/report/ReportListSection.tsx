import { Image, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type {
  ChatReportCardProps,
  ReportListSectionProps,
  WeeklyReportCardProps,
} from '../../types/report';
import {
  formatReportDurationBetween,
  formatReportDurationSeconds,
} from '../../utils/report/formatReportDuration';
import CupCharacter from '../../assets/images/collection/CupCharacter';
import ProfileAvatar from '../mypage/ProfileAvatar';
import { ReportListLoadingSkeleton } from './ReportLoadingSkeleton';

function ReportListSection({
  report,
  profileColorTone = 'yellow',
  profileName = '우리 아이',
  status = 'default',
  onChatReportPress,
  onWeeklyReportPress,
}: ReportListSectionProps) {
  const weeklyReport = report.weeklyReport;
  const isLoading = status === 'loading';
  const hasReports =
    !isLoading && (report.dailyReports.length > 0 || Boolean(weeklyReport));
  const reportCount = report.dailyReports.length + (weeklyReport ? 1 : 0);
  const dateParts = getDateParts(report.date);

  return (
    <View className="mt-5 rounded-3xl bg-white px-5 py-5 shadow-sm">
      <View className="h-10 flex-row items-center justify-between">
        <View className="flex-1 justify-center pr-4">
          <Text className="font-nanumBold text-base text-black/50">
            {dateParts.month}월 {dateParts.day}일
          </Text>
        </View>
        {hasReports ? (
          <View className="rounded-full bg-background-base px-3.5 py-2">
            <Text className="font-nanumExtraBold text-sm text-black/50">
              {reportCount}개
            </Text>
          </View>
        ) : null}
      </View>

      {isLoading ? (
        <ReportListLoadingSkeleton />
      ) : hasReports ? (
        <View className="mt-5 gap-3">
          {weeklyReport && (
            <WeeklyReportCard
              report={weeklyReport}
              profileColorTone={profileColorTone}
              profileName={profileName}
              onPress={() => onWeeklyReportPress(weeklyReport.reportId)}
            />
          )}

          {report.dailyReports.map((item) => (
            <ChatReportCard
              key={item.chatSessionId}
              item={item}
              onPress={() => onChatReportPress(item.chatSessionId)}
            />
          ))}
        </View>
      ) : (
        <ReportListState
          title="오늘은 아직 기록이 없어요"
          description="점이 있는 날짜에서 리포트를 확인할 수 있어요."
        />
      )}
    </View>
  );
}

function ReportListState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <View className="min-h-56 items-center justify-center rounded-3xl bg-white px-4 pb-4 pt-2">
      <CupCharacter size={92} />
      <Text className="mt-4 text-center font-nanumExtraBold text-2xl text-black">
        {title}
      </Text>
      <Text className="mt-2 text-center font-nanumBold text-base leading-6 text-black/50">
        {description}
      </Text>
    </View>
  );
}

function WeeklyReportCard({
  report,
  profileColorTone,
  profileName,
  onPress,
}: WeeklyReportCardProps) {
  return (
    <Pressable
      accessibilityLabel="주간 리포트 보기"
      accessibilityRole="button"
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`rounded-2xl bg-white px-4 py-3.5 ${
            pressed ? 'opacity-80' : 'opacity-100'
          }`}
        >
          <View className="mb-3 border-b border-black/5 pb-2">
            <Text className="font-nanumExtraBold text-base text-black/60">
              {formatRange(report.periodStartDate, report.periodEndDate)}
            </Text>
          </View>

          <View className="flex-row items-center">
            <View className="h-14 w-14 items-center justify-center">
              <ProfileAvatar colorTone={profileColorTone} size={56} />
            </View>
            <View className="ml-3 flex-1">
              <View className="flex-row items-center">
                <Text className="font-nanumExtraBold text-lg text-black">
                  {profileName}의 일주일 성장노트
                </Text>
                <SproutIcon />
              </View>
              <Text className="mt-1 font-nanumBold text-sm text-black/60">
                대화 {formatChatSessions(report.totalChatSessions)} · 총{' '}
                {formatReportDurationSeconds(report.totalChatDurationSeconds)}
              </Text>
            </View>
            <Text className="font-nanumExtraBold text-2xl text-black/30">
              ›
            </Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

function SproutIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 20V10"
        stroke="#81DD30"
        strokeLinecap="round"
        strokeWidth={2.5}
      />
      <Path d="M12 10C9 5.5 5.5 5 3.5 5.5C4 9 6.5 11.5 12 10Z" fill="#81DD30" />
      <Path
        d="M12 10C14 5 18 3.5 21 4C20.5 8.5 17.5 11.5 12 10Z"
        fill="#81DD30"
      />
    </Svg>
  );
}

function ChatReportCard({ item, onPress }: ChatReportCardProps) {
  return (
    <Pressable
      accessibilityLabel={`${item.characterName} 대화 리포트 보기`}
      accessibilityRole="button"
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`rounded-2xl bg-white p-4 ${
            pressed ? 'opacity-80' : 'opacity-100'
          }`}
        >
          <View className="flex-row items-center">
            <View className="relative h-14 w-14">
              <View className="absolute -bottom-1 left-0 h-14 w-14 rounded-full bg-black/5" />
              <View className="h-14 w-14 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-white shadow-sm">
                {item.thumbnailImageUrl ? (
                  <Image
                    className="h-full w-full rounded-full"
                    source={{ uri: item.thumbnailImageUrl }}
                  />
                ) : (
                  <CupCharacter size={48} />
                )}
              </View>
            </View>
            <View className="ml-3 flex-1">
              <Text className="font-nanumExtraBold text-lg text-black">
                {item.characterName}와 대화했어요
              </Text>
              <Text className="mt-1 font-nanumBold text-sm text-black/50">
                {formatReportDurationBetween(item.startedAt, item.endedAt)}
              </Text>
            </View>
            <Text className="font-nanumExtraBold text-2xl text-black/30">
              ›
            </Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}

function getDateParts(date: string) {
  const [, month, day] = date.split('-');

  return {
    month: Number(month),
    day: Number(day),
  };
}

function formatRange(start: string, end: string) {
  return `${start.slice(5).replace('-', '.')} - ${end.slice(5).replace('-', '.')}`;
}

function formatChatSessions(value: number | string | null | undefined) {
  const count = Number(value ?? 0);

  return `${Number.isFinite(count) ? count : 0}회`;
}

export default ReportListSection;

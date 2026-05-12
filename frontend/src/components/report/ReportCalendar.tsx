import { Pressable, Text, View } from 'react-native';
import type {
  ReportCalendarDay,
  ReportCalendarLegendDotProps,
  ReportCalendarProps,
} from '../../types/report';

const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];

function ReportCalendar({
  year,
  month,
  days,
  selectedDate,
  onSelectDate,
  onChangeMonth,
}: ReportCalendarProps) {
  const cells = buildCalendarCells(year, month, days);
  const todayKey = toDateKey(new Date());

  return (
    <View className="-mx-2 px-1 py-2">
      <View className="mb-6 flex-row items-center justify-between px-1">
        <Pressable
          accessibilityLabel="이전 달"
          accessibilityRole="button"
          className="h-10 w-10 items-center justify-center rounded-full bg-white"
          onPress={() => onChangeMonth(-1)}
        >
          <Text className="font-nanumExtraBold text-2xl text-black">‹</Text>
        </Pressable>
        <Text className="font-nanumExtraBold text-3xl text-black">
          {month}월
        </Text>
        <Pressable
          accessibilityLabel="다음 달"
          accessibilityRole="button"
          className="h-10 w-10 items-center justify-center rounded-full bg-white"
          onPress={() => onChangeMonth(1)}
        >
          <Text className="font-nanumExtraBold text-2xl text-black">›</Text>
        </Pressable>
      </View>

      <View className="mb-1 flex-row px-1">
        {WEEKDAYS.map((day) => (
          <Text
            key={day}
            className="flex-1 text-center font-nanumExtraBold text-xs text-black/70"
          >
            {day}
          </Text>
        ))}
      </View>

      <View className="flex-row flex-wrap">
        {cells.map((cell, index) => {
          const isSelected = cell?.date === selectedDate;
          const isToday = cell?.date === todayKey;
          const hasDailyReport = Boolean(cell && cell.dailyReportCount > 0);
          const hasWeeklyReport = Boolean(cell?.weeklyReportId);

          return (
            <View
              key={cell?.date ?? `empty-${index}`}
              className="w-[14.285%] p-0.5"
            >
              {cell ? (
                <Pressable
                  accessibilityLabel={`${cell.date} 리포트`}
                  accessibilityRole="button"
                  className={`aspect-square items-center justify-center rounded-2xl ${
                    isSelected
                      ? 'bg-primary'
                      : isToday
                        ? 'bg-background-yellow'
                        : 'bg-background-base'
                  }`}
                  onPress={() => onSelectDate(cell.date)}
                >
                  <Text className="font-nanumExtraBold text-sm text-black">
                    {Number(cell.date.slice(-2))}
                  </Text>
                  <View className="mt-1 h-2 flex-row items-center justify-center">
                    {hasDailyReport && (
                      <View className="mx-0.5 h-1.5 w-1.5 rounded-full bg-info" />
                    )}
                    {hasWeeklyReport && (
                      <View className="mx-0.5 h-1.5 w-1.5 rounded-full bg-button-pink" />
                    )}
                  </View>
                </Pressable>
              ) : (
                <View className="aspect-square" />
              )}
            </View>
          );
        })}
      </View>

      <View className="mt-3 flex-row items-center justify-center gap-4">
        <LegendDot className="bg-info" label="대화 리포트" />
        <LegendDot className="bg-button-pink" label="주간 리포트" />
      </View>
    </View>
  );
}

function LegendDot({ className, label }: ReportCalendarLegendDotProps) {
  return (
    <View className="flex-row items-center">
      <View className={`mr-1.5 h-2 w-2 rounded-full ${className}`} />
      <Text className="font-nanumBold text-xs text-black/50">{label}</Text>
    </View>
  );
}

function buildCalendarCells(
  year: number,
  month: number,
  days: ReportCalendarDay[],
) {
  const firstDate = new Date(year, month - 1, 1);
  const mondayBasedFirstDay = (firstDate.getDay() + 6) % 7;
  const cells: Array<ReportCalendarDay | null> = Array.from(
    { length: mondayBasedFirstDay },
    () => null,
  );

  return [...cells, ...days];
}

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export default ReportCalendar;

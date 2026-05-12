import { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

const WEEKLY_REPORT_PAGE_HEIGHT_RATIO = 1.96;
const WEEKLY_REPORT_HORIZONTAL_MARGIN = 48;
const WEEKLY_REPORT_PAGINATION_SPACE = 36;

function SkeletonBlock({ className }: { className: string }) {
  return <View className={`bg-background-base ${className}`} />;
}

function SkeletonBar({ className }: { className: string }) {
  return <View className={`bg-background-gray ${className}`} />;
}

export function ReportOverviewLoadingSkeleton() {
  return (
    <View>
      <View className="-mx-2 px-1 py-2">
        <View className="mb-6 flex-row items-center justify-between">
          <SkeletonBlock className="h-14 w-14 rounded-full" />
          <SkeletonBar className="h-9 w-16 rounded-full" />
          <SkeletonBlock className="h-14 w-14 rounded-full" />
        </View>

        <View className="mb-4 flex-row">
          {[0, 1, 2, 3, 4, 5, 6].map((item) => (
            <View key={item} className="flex-1 items-center">
              <SkeletonBar className="h-4 w-5 rounded-full" />
            </View>
          ))}
        </View>

        <View className="gap-3">
          {[0, 1, 2, 3, 4].map((row) => (
            <View key={row} className="flex-row">
              {[0, 1, 2, 3, 4, 5, 6].map((column) => {
                const isSelected = row === 1 && column === 5;

                return (
                  <View
                    key={`${row}-${column}`}
                    className="flex-1 items-center p-0.5"
                  >
                    <SkeletonBlock
                      className={`h-14 w-14 ${
                        isSelected ? 'rounded-2xl' : 'rounded-full'
                      }`}
                    />
                  </View>
                );
              })}
            </View>
          ))}
        </View>

        <View className="mt-5 flex-row items-center justify-center gap-4">
          <View className="flex-row items-center">
            <SkeletonBlock className="h-3 w-3 rounded-full" />
            <SkeletonBar className="ml-1.5 h-4 w-16 rounded-full" />
          </View>
          <View className="flex-row items-center">
            <SkeletonBlock className="h-3 w-3 rounded-full" />
            <SkeletonBar className="ml-1.5 h-4 w-16 rounded-full" />
          </View>
        </View>
      </View>

      <View className="mt-5 rounded-3xl bg-white px-5 py-5 shadow-sm">
        <View className="h-10 flex-row items-center justify-between">
          <SkeletonBar className="h-5 w-20 rounded-full" />
          <SkeletonBlock className="h-10 w-14 rounded-full" />
        </View>

        <View className="mt-5">
          <View className="border-b border-black/5 pb-3">
            <SkeletonBar className="h-5 w-28 rounded-full" />
          </View>
          <View className="mt-5 flex-row items-center">
            <SkeletonBlock className="h-14 w-14 rounded-full" />
            <View className="ml-3 flex-1">
              <SkeletonBar className="h-6 w-48 rounded-full" />
              <SkeletonBar className="mt-2 h-4 w-32 rounded-full" />
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export function ReportListLoadingSkeleton() {
  return (
    <View className="mt-5 min-h-56 justify-center">
      <View className="gap-5">
        <View className="border-b border-black/5 pb-3">
          <SkeletonBar className="h-5 w-28 rounded-full" />
        </View>

        <View className="flex-row items-center">
          <SkeletonBlock className="h-14 w-14 rounded-full" />
          <View className="ml-3 flex-1">
            <SkeletonBar className="h-6 w-48 rounded-full" />
            <SkeletonBar className="mt-2 h-4 w-32 rounded-full" />
          </View>
        </View>
      </View>
    </View>
  );
}

export function ReportDetailLoadingSkeleton() {
  return (
    <View>
      <View className="items-center pt-2">
        <SkeletonBlock className="h-44 w-44 rounded-full" />
        <SkeletonBar className="mt-4 h-7 w-24 rounded-full" />
        <SkeletonBar className="mt-2 h-5 w-32 rounded-full" />
      </View>

      <View className="mt-8 rounded-t-[32px] bg-white px-6 py-8 shadow-sm">
        <View className="flex-row items-center">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBar className="ml-3 h-8 w-40 rounded-full" />
        </View>

        <View className="mt-5 min-h-[160px] rounded-2xl border border-black/10 bg-white px-4 py-5">
          <SkeletonBar className="h-4 w-full rounded-full" />
          <SkeletonBar className="mt-3 h-4 w-full rounded-full" />
          <SkeletonBar className="mt-3 h-4 w-4/5 rounded-full" />
          <SkeletonBar className="mt-3 h-4 w-2/3 rounded-full" />
        </View>

        <View className="mt-8 flex-row items-center">
          <SkeletonBlock className="h-9 w-9 rounded-full" />
          <SkeletonBar className="ml-3 h-8 w-40 rounded-full" />
        </View>
      </View>
    </View>
  );
}

export function WeeklyReportLoadingSkeleton({
  availableHeight = 0,
}: {
  availableHeight?: number;
}) {
  const { width } = useWindowDimensions();
  const maxReportHeight =
    availableHeight > WEEKLY_REPORT_PAGINATION_SPACE
      ? availableHeight - WEEKLY_REPORT_PAGINATION_SPACE
      : Number.POSITIVE_INFINITY;
  const maxReportWidthByHeight = Math.floor(
    maxReportHeight / WEEKLY_REPORT_PAGE_HEIGHT_RATIO,
  );
  const reportCardWidth = Math.max(
    Math.min(
      width - WEEKLY_REPORT_HORIZONTAL_MARGIN,
      maxReportWidthByHeight,
    ),
    1,
  );
  const pageHeight = Math.round(
    reportCardWidth * WEEKLY_REPORT_PAGE_HEIGHT_RATIO,
  );
  const sectionHeight =
    availableHeight > 0
      ? availableHeight
      : pageHeight + WEEKLY_REPORT_PAGINATION_SPACE;
  const cardStyle = useMemo<StyleProp<ViewStyle>>(
    () => ({
      height: pageHeight,
      width: reportCardWidth,
    }),
    [pageHeight, reportCardWidth],
  );
  const sectionStyle = useMemo<StyleProp<ViewStyle>>(
    () => ({ height: sectionHeight }),
    [sectionHeight],
  );

  return (
    <View
      className="w-full items-center justify-center"
      style={sectionStyle}
    >
      <View
        className="overflow-hidden rounded-3xl bg-white px-6 pb-7 pt-7 shadow-sm"
        style={cardStyle}
      >
        <View className="items-center">
          <SkeletonBlock className="h-72 w-full rounded-3xl" />
          <SkeletonBlock className="-mt-6 h-12 w-12 rounded-full border-4 border-white" />
        </View>

        <View className="mt-8">
          <SkeletonBar className="h-6 w-48 rounded-full" />
          <SkeletonBar className="mt-4 h-10 w-36 rounded-xl" />
          <SkeletonBar className="mt-2 h-10 w-44 rounded-xl" />
          <SkeletonBlock className="mt-3 h-3 w-44 rounded-full" />
        </View>

        <View className="mt-7 flex-row gap-3">
          {[0, 1].map((item) => (
            <View
              key={item}
              className="h-28 flex-1 rounded-3xl bg-white px-4 py-4 shadow-sm"
            >
              <SkeletonBlock className="h-10 w-10 rounded-full" />
              <SkeletonBar className="mt-4 h-7 w-24 rounded-full" />
            </View>
          ))}
        </View>

        <View className="absolute bottom-8 left-0 right-0 items-center">
          <View className="flex-row items-center gap-2">
            <SkeletonBlock className="h-2 w-6 rounded-full" />
            {[0, 1, 2, 3].map((item) => (
              <SkeletonBar key={item} className="h-2 w-2 rounded-full" />
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

export function ChatMessagesLoadingSkeleton() {
  return (
    <View className="px-6 py-6">
      <View className="self-start rounded-3xl rounded-tl-sm bg-white px-5 py-4 shadow-sm">
        <SkeletonBar className="h-4 w-44 rounded-full" />
        <SkeletonBar className="mt-3 h-4 w-32 rounded-full" />
      </View>

      <View className="mt-4 self-end rounded-3xl rounded-tr-sm bg-background-yellow px-5 py-4 shadow-sm">
        <SkeletonBar className="h-4 w-36 rounded-full" />
      </View>

      <View className="mt-4 self-start rounded-3xl rounded-tl-sm bg-white px-5 py-4 shadow-sm">
        <SkeletonBar className="h-4 w-52 rounded-full" />
        <SkeletonBar className="mt-3 h-4 w-40 rounded-full" />
      </View>
    </View>
  );
}

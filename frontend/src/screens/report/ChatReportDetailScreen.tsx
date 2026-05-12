import { useEffect } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import CupCharacter from '../../assets/images/collection/CupCharacter';
import DetailHeader from '../../components/common/DetailHeader';
import { ReportDetailLoadingSkeleton } from '../../components/report/ReportLoadingSkeleton';
import ReportStateCard from '../../components/report/ReportStateCard';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import { useChatReport } from '../../hooks/report/useChatReport';
import { formatReportDurationSeconds } from '../../utils/report/formatReportDuration';
import { getReportErrorMessage } from '../../utils/report/getReportErrorMessage';
import type {
  ChatReportDetail,
  ChatReportDetailScreenProps,
} from '../../types/report';

const BEAR_ICON = require('../../assets/images/report/bear.webp');
const BUBBLE_ICON = require('../../assets/images/report/bubble.webp');

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView);

function ChatReportDetailScreen({
  chatSessionId,
  onBack,
  onChatDetailPress,
}: ChatReportDetailScreenProps) {
  const sheetOpacity = useSharedValue(0);
  const sheetTranslateY = useSharedValue(52);
  const selectedProfileQuery = useSelectedProfile();
  const profileId = selectedProfileQuery.selectedProfileId;
  const targetChatSessionId = chatSessionId ?? '';
  const chatQuery = useChatReport({
    profileId,
    chatSessionId,
  });
  const report = normalizeChatReport(chatQuery.data, targetChatSessionId);
  const childName = selectedProfileQuery.selectedProfile?.name ?? '우리 아이';

  useEffect(() => {
    sheetOpacity.value = withTiming(1, { duration: 480 });
    sheetTranslateY.value = withTiming(0, {
      duration: 560,
      easing: Easing.out(Easing.cubic),
    });
  }, [sheetOpacity, sheetTranslateY]);

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.value,
    transform: [{ translateY: sheetTranslateY.value }],
  }));

  return (
    <View className="flex-1 bg-background-base">
      <DetailHeader title={`${childName}의 대화노트`} onBack={onBack} />
      <AnimatedScrollView
        className="flex-1"
        contentContainerClassName="flex-grow"
        showsVerticalScrollIndicator={false}
      >
        {selectedProfileQuery.isLoading ? (
          <View className="px-6 pt-6">
            <ReportDetailLoadingSkeleton />
          </View>
        ) : selectedProfileQuery.isError ? (
          <View className="px-6 pt-6">
            <ReportStateCard
              title="프로필을 불러오지 못했어요"
              description={getReportErrorMessage(selectedProfileQuery.error)}
              tone="error"
            />
          </View>
        ) : !profileId ? (
          <View className="px-6 pt-6">
            <ReportStateCard
              title="선택된 프로필이 없어요"
              description="자녀 프로필을 먼저 선택한 뒤 리포트를 확인해 주세요."
              tone="error"
            />
          </View>
        ) : !chatSessionId ? (
          <View className="px-6 pt-6">
            <ReportStateCard
              title="대화 리포트를 찾을 수 없어요"
              description="선택한 대화 정보가 올바르지 않아요."
              tone="error"
            />
          </View>
        ) : chatQuery.isLoading ? (
          <View className="px-6 pt-6">
            <ReportDetailLoadingSkeleton />
          </View>
        ) : chatQuery.isError ? (
          <View className="px-6 pt-6">
            <ReportStateCard
              title="대화 리포트를 불러오지 못했어요"
              description={getReportErrorMessage(chatQuery.error)}
              tone="error"
            />
          </View>
        ) : report ? (
          <>
            <View className="px-6 pt-2">
              <View className="mt-4 items-center">
                <View className="rounded-full bg-white p-2">
                  {report.character.thumbnailImageUrl ? (
                    <Image
                      className="h-44 w-44 rounded-full"
                      source={{ uri: report.character.thumbnailImageUrl }}
                    />
                  ) : (
                    <CupCharacter size={176} />
                  )}
                </View>
                <Text className="mt-4 font-nanumExtraBold text-2xl text-black">
                  {report.character.characterName || '이름 없음'}
                </Text>
                <Text className="mt-1 font-nanum text-base text-black/80">
                  대화 시간{' '}
                  {formatReportDurationSeconds(
                    report.chatSession.actualDurationSeconds,
                  )}
                </Text>
              </View>
            </View>

            <Animated.View
              className="mt-8 flex-1 rounded-t-[32px] bg-white px-6 py-8 shadow-sm"
              style={sheetAnimatedStyle}
            >
              <View className="flex-row items-center">
                <View className="h-9 w-9 items-center justify-center">
                  <Image
                    className="h-9 w-9"
                    resizeMode="contain"
                    source={BEAR_ICON}
                  />
                </View>
                <Text className="ml-3 font-nanumExtraBold text-2xl text-black">
                  오늘의 이야기
                </Text>
              </View>

              <View className="mt-5 min-h-[160px] rounded-2xl border border-black/10 bg-white px-4 py-5">
                <Text className="font-nanum text-lg leading-8 text-black/70">
                  {report.summary.conversationSummary ||
                    '대화 요약 정보가 아직 없어요.'}
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                className="mt-8 flex-row items-center justify-between"
                onPress={() => onChatDetailPress(targetChatSessionId)}
              >
                <View className="flex-row items-center">
                  <View className="h-9 w-9 items-center justify-center">
                    <Image
                      className="h-9 w-9"
                      resizeMode="contain"
                      source={BUBBLE_ICON}
                    />
                  </View>
                  <Text className="ml-3 font-nanumExtraBold text-2xl text-black">
                    대화 다시보기
                  </Text>
                </View>
                <Text className="font-nanumExtraBold text-2xl text-black/30">
                  ›
                </Text>
              </Pressable>

              <View className="mt-5 pb-8" />
            </Animated.View>
          </>
        ) : (
          <View className="px-6 pt-6">
            <ReportStateCard
              title="대화 리포트가 없어요"
              description="해당 대화의 리포트가 아직 생성되지 않았어요."
            />
          </View>
        )}
      </AnimatedScrollView>
    </View>
  );
}

function normalizeChatReport(
  report: ChatReportDetail | null | undefined,
  chatSessionId: string,
): ChatReportDetail | null {
  if (!report) {
    return null;
  }

  return {
    ...report,
    chatSessionId: report.chatSessionId ?? chatSessionId,
    character: {
      ...report.character,
      characterId: report.character?.characterId ?? 0,
      characterName: report.character?.characterName ?? '',
      thumbnailImageUrl: report.character?.thumbnailImageUrl ?? '',
    },
    chatSession: {
      ...report.chatSession,
      actualDurationSeconds: report.chatSession?.actualDurationSeconds ?? 0,
      startedAt: report.chatSession?.startedAt ?? '',
      endedAt: report.chatSession?.endedAt ?? '',
    },
    summary: {
      ...report.summary,
      conversationSummary: report.summary?.conversationSummary ?? '',
    },
  };
}

export default ChatReportDetailScreen;

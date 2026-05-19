import { useEffect, useMemo } from 'react';
import { FlatList, Image, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import CupCharacter from '../../assets/images/collection/CupCharacter';
import DetailHeader from '../../components/common/DetailHeader';
import { ChatMessagesLoadingSkeleton } from '../../components/report/ReportLoadingSkeleton';
import ReportStateCard from '../../components/report/ReportStateCard';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import { useChatReport } from '../../hooks/report/useChatReport';
import { useChatMessages } from '../../hooks/report/useChatMessages';
import { getReportErrorMessage } from '../../utils/report/getReportErrorMessage';
import type { ChatDetailScreenProps, ChatMessage } from '../../types/report';

function ChatDetailScreen({ chatSessionId, onBack }: ChatDetailScreenProps) {
  const selectedProfileQuery = useSelectedProfile();
  const profileId = selectedProfileQuery.selectedProfileId;
  const messagesQuery = useChatMessages({
    profileId,
    chatSessionId,
  });
  const chatReportQuery = useChatReport({
    profileId,
    chatSessionId,
  });

  const messages = useMemo(() => {
    const apiMessages =
      messagesQuery.data?.pages.flatMap((page) => page.messages ?? []) ?? [];

    return apiMessages.slice().reverse();
  }, [messagesQuery.data]);

  const thumbnailImageUrl =
    chatReportQuery.data?.character?.thumbnailImageUrl ?? '';
  const conversationDateLabel = formatConversationDate(
    messages[0]?.createdAt ?? '',
  );

  const renderItem = ({
    item,
    index,
  }: {
    item: ChatMessage;
    index: number;
  }) => (
    <AnimatedChatMessage
      animationOrder={index}
      thumbnailImageUrl={thumbnailImageUrl}
      item={item}
    />
  );

  return (
    <View className="flex-1 bg-background-base">
      <DetailHeader title="대화 내역" onBack={onBack} />

      {selectedProfileQuery.isLoading ? (
        <ChatMessagesLoadingSkeleton />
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
            title="대화 내역을 찾을 수 없어요"
            description="선택한 대화 정보가 올바르지 않아요."
            tone="error"
          />
        </View>
      ) : messagesQuery.isLoading ? (
        <ChatMessagesLoadingSkeleton />
      ) : messagesQuery.isError ? (
        <View className="px-6 pt-6">
          <ReportStateCard
            title="대화 내역을 불러오지 못했어요"
            description={getReportErrorMessage(messagesQuery.error)}
            tone="error"
          />
        </View>
      ) : messages.length === 0 ? (
        <View className="px-6 pt-6">
          <ReportStateCard
            title="대화 내역이 없어요"
            description="아직 표시할 수 있는 메시지가 없어요."
          />
        </View>
      ) : (
        <View className="flex-1">
          <View className="flex-row items-center px-6 pb-3 pt-4">
            <View className="h-px flex-1 bg-black/10" />
            <Text className="mx-3 font-nanumExtraBold text-sm text-black/35">
              {conversationDateLabel}
            </Text>
            <View className="h-px flex-1 bg-black/10" />
          </View>
          <FlatList
            inverted
            data={messages}
            keyExtractor={(item) => String(item.messageId)}
            renderItem={renderItem}
            className="flex-1 px-6"
            contentContainerClassName="pb-6 pt-2"
            showsVerticalScrollIndicator={false}
            onEndReached={() => {
              if (
                messagesQuery.hasNextPage &&
                !messagesQuery.isFetchingNextPage
              ) {
                messagesQuery.fetchNextPage();
              }
            }}
            onEndReachedThreshold={0.4}
          />
        </View>
      )}
    </View>
  );
}

function AnimatedChatMessage({
  item,
  animationOrder,
  thumbnailImageUrl,
}: {
  item: ChatMessage;
  animationOrder: number;
  thumbnailImageUrl: string;
}) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(18);
  const isUser = item.senderType === 'USER';

  useEffect(() => {
    const delay = Math.min(animationOrder, 12) * 85;

    opacity.value = withDelay(delay, withTiming(1, { duration: 420 }));
    translateY.value = withDelay(
      delay,
      withTiming(0, {
        duration: 520,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [animationOrder, opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      className={`mb-4 ${isUser ? 'items-end' : 'items-start'}`}
      style={animatedStyle}
    >
      <View
        className={`flex-row items-end ${isUser ? 'justify-end' : 'justify-start'}`}
      >
        {!isUser ? (
          <CharacterMessageAvatar imageUrl={thumbnailImageUrl} />
        ) : null}

        <View
          className={`max-w-[76%] rounded-3xl px-5 py-3.5 shadow-sm ${
            isUser ? 'rounded-br-md bg-primary' : 'ml-2 rounded-bl-md bg-white'
          }`}
        >
          <Text className="font-nanum text-base leading-7 text-black/85">
            {item.content}
          </Text>
        </View>
      </View>
      <Text
        className={`mt-1.5 font-nanumBold text-xs text-black/35 ${
          isUser ? 'mr-1' : 'ml-14'
        }`}
      >
        {formatMessageTime(item.createdAt)}
      </Text>
    </Animated.View>
  );
}

function CharacterMessageAvatar({ imageUrl }: { imageUrl: string }) {
  return (
    <View className="relative h-11 w-11">
      <View className="absolute -bottom-0.5 left-0 h-11 w-11 rounded-full bg-black/5" />
      <View className="h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-white shadow-sm">
        {imageUrl ? (
          <Image
            className="h-full w-full rounded-full"
            source={{ uri: imageUrl }}
          />
        ) : (
          <CupCharacter size={38} />
        )}
      </View>
    </View>
  );
}

function formatConversationDate(value: string) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return '';
  }

  return `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

function formatMessageTime(value: string) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return '';
  }

  const hours = date.getHours();
  const meridiem = hours < 12 ? '오전' : '오후';
  const displayHours = hours % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${meridiem} ${displayHours}:${minutes}`;
}

export default ChatDetailScreen;

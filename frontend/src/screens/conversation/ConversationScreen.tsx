import { useCallback, useEffect, useRef, useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';
import {
  Animated,
  Image,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';

import type { ApiResponse } from '../../api/api';
import { endConversation } from '../../api/conversation/endConversation';
import { getConversationMessages } from '../../api/conversation/getConversationMessages';
import { sendConversationMessage } from '../../api/conversation/sendConversationMessage';
import { subscribeConversation } from '../../api/conversation/subscribeConversation';
import { deleteTempWavFile, writeTempWavFile } from '../../ai/tempWavFile';
import {
  playConversationTts,
  stopConversationTts,
} from '../../ai/ttsAudioPlayback';
import CallEndIcon from '../../assets/icons/conversation/callEndIcon.svg';
import CallEndInactiveIcon from '../../assets/icons/conversation/callEndInactiveIcon.svg';
import LockIcon from '../../assets/icons/conversation/lockIcon.svg';
import MessageIcon from '../../assets/icons/conversation/messageIcon.svg';
import UnlockIcon from '../../assets/icons/conversation/unlockIcon.svg';
import PinVerifyModal from '../../components/collection/PinVerifyModal';
import AnimatedCharacterPreview from '../../components/conversation/AnimatedCharacterPreview';
import BubblePlayground, {
  BubbleGraphic,
  type BubbleTarget,
} from '../../components/conversation/BubblePlayground';
import ConversationStage from '../../components/conversation/ConversationStage';
import { ChatMessagesLoadingSkeleton } from '../../components/report/ReportLoadingSkeleton';
import useCharacterStageMotion, {
  DEFAULT_FIELD_TOP_RATIO,
  DEFAULT_FIELD_BOTTOM_RATIO,
} from '../../hooks/conversation/useCharacterStageMotion';
import { useVerifyPin } from '../../hooks/mypage/useVerifyPin';
import { useVADRecorder } from '../../hooks/useVADRecorder';
import { useAuthStore } from '../../store/useAuthStore';
import { useConversationStore } from '../../store/useConversationStore';
import type {
  ChatConversationCompletedEvent,
  ChatConversationMessage,
  ConversationMessage,
} from '../../types/conversation';
import type { ScreenName } from '../../types/navigation';

const HISTORY_PAGE_SIZE = 20;
const MISSED_MESSAGES_PAGE_SIZE = 50;
const MAX_MISSED_MESSAGE_SYNC_PAGES = 10;
const MIC_ICON = require('../../assets/images/conversation/micIcon.png');
const MIC_MUTE_ICON = require('../../assets/images/conversation/micMuteICon.png');
const MIN_VOICE_MESSAGE_BYTES = 44;
const MIN_VOICE_MESSAGE_DURATION_MS = 800;

type ConversationScreenProps = {
  navigate: (screen: ScreenName) => void;
};

function ConversationScreen({ navigate }: ConversationScreenProps) {
  const queryClient = useQueryClient();
  const [isEndingConversation, setIsEndingConversation] = useState(false);
  const [isSendingVoice, setIsSendingVoice] = useState(false);
  const [isAwaitingAiResponse, setIsAwaitingAiResponse] = useState(false);
  const [isHistoryVisible, setIsHistoryVisible] = useState(false);
  const [isControlsLocked, setIsControlsLocked] = useState(true);
  const [isPinVerifyModalVisible, setIsPinVerifyModalVisible] = useState(false);
  const [isVoiceMonitoringEnabled, setIsVoiceMonitoringEnabled] =
    useState(true);
  const [pin, setPin] = useState('');
  const [pinErrorMessage, setPinErrorMessage] = useState('');
  const [isCharacterSpeaking, setIsCharacterSpeaking] = useState(false);
  const [greetingAnimationKey, setGreetingAnimationKey] = useState(0);
  const [happyJumpAnimationKey, setHappyJumpAnimationKey] = useState(0);
  const [laughAnimationKey, setLaughAnimationKey] = useState(0);
  const [bubbleTarget, setBubbleTarget] = useState<BubbleTarget | null>(null);
  const [poppedBubbleId, setPoppedBubbleId] = useState<number | null>(null);
  const [isBubbleModeEnabled, setIsBubbleModeEnabled] = useState(false);
  const [bubblePopReactionDirection, setBubblePopReactionDirection] = useState<
    -1 | 1
  >(1);
  const [bubblePopReactionKey, setBubblePopReactionKey] = useState(0);
  const [isBubblePopReacting, setIsBubblePopReacting] = useState(false);
  const [isAtEngagedPosition, setIsAtEngagedPosition] = useState(false);
  const lastSentUtteranceCountRef = useRef(0);
  const isAwaitingAiResponseRef = useRef(false);
  const isEndingConversationRef = useRef(false);
  const isSendingVoiceRef = useRef(false);
  const isVoiceMonitoringEnabledRef = useRef(true);
  const stageWidthRef = useRef(0);
  const accessToken = useAuthStore((state) => state.accessToken);
  const profileId = useConversationStore((state) => state.profileId);
  const chatSessionId = useConversationStore((state) => state.chatSessionId);
  const character = useConversationStore((state) => state.character);
  const currentEmotion = useConversationStore((state) => state.currentEmotion);
  const connectionStatus = useConversationStore(
    (state) => state.connectionStatus,
  );
  const recorder = useVADRecorder();
  const {
    discardPendingSpeech,
    error: recorderError,
    getLastUtteranceWavBytes,
    isMonitoring,
    isSpeechActive,
    lastUtteranceDurationMs,
    startMonitoring,
    stopMonitoring,
    utteranceCount,
  } = recorder;
  const verifyPinMutation = useVerifyPin();
  const messages = useConversationStore((state) => state.messages);
  const errorMessage = useConversationStore((state) => state.errorMessage);
  const addConversationPair = useConversationStore(
    (state) => state.addConversationPair,
  );
  const addConversationMessages = useConversationStore(
    (state) => state.addConversationMessages,
  );
  const setConnectionStatus = useConversationStore(
    (state) => state.setConnectionStatus,
  );
  const setConversationCharacter = useConversationStore(
    (state) => state.setConversationCharacter,
  );
  const setCurrentEmotion = useConversationStore(
    (state) => state.setCurrentEmotion,
  );
  const setErrorMessage = useConversationStore(
    (state) => state.setErrorMessage,
  );

  const historyQuery = useInfiniteQuery({
    queryKey: ['conversationMessages', profileId, chatSessionId],
    queryFn: ({ pageParam }) => {
      if (!profileId || !chatSessionId) {
        throw new Error('대화 세션 정보가 없습니다.');
      }

      return getConversationMessages({
        profileId,
        chatSessionId,
        cursor: pageParam,
        size: HISTORY_PAGE_SIZE,
        accessToken,
      });
    },
    enabled: isHistoryVisible && Boolean(profileId && chatSessionId),
    initialPageParam: null as number | null,
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.nextCursor : undefined,
  });

  const apiHistoryMessages = historyQuery.data
    ? historyQuery.data.pages
        .slice()
        .reverse()
        .flatMap((page) => page.messages)
    : [];
  const historyMessages = mergeMessages(apiHistoryMessages, messages);
  const visibleErrorMessage = errorMessage ?? recorderError;
  const areSessionControlsDisabled = !profileId || !chatSessionId;
  const isVoiceButtonDisabled =
    areSessionControlsDisabled || isSendingVoice || isEndingConversation;
  const isEndButtonDisabled =
    isControlsLocked || areSessionControlsDisabled || isEndingConversation;
  const canOpenHistory = !isControlsLocked;
  const characterFocusMode =
    isCharacterSpeaking || isAwaitingAiResponse || isSendingVoice
      ? 'speaking'
      : isSpeechActive
        ? 'listening'
        : 'free';
  const isThinking =
    (isSendingVoice || isAwaitingAiResponse) && !isCharacterSpeaking;
  const activeBubbleTarget =
    characterFocusMode === 'free' && !isBubblePopReacting
      ? bubbleTarget?.point
      : null;
  const handleEngagedReached = useCallback(() => {
    setIsAtEngagedPosition(true);
  }, []);
  const handleBubbleTargetReached = useCallback(() => {
    setPoppedBubbleId((previousPoppedBubbleId) => {
      if (!bubbleTarget || previousPoppedBubbleId === bubbleTarget.id) {
        return previousPoppedBubbleId;
      }

      const stageCenterX = stageWidthRef.current / 2;
      setBubblePopReactionDirection(
        bubbleTarget.point.x < stageCenterX ? 1 : -1,
      );
      setIsBubblePopReacting(true);
      setBubblePopReactionKey((key) => key + 1);

      return bubbleTarget.id;
    });
  }, [bubbleTarget]);
  const { characterMotionStyle, handleStageLayout, stageSize } =
    useCharacterStageMotion({
      characterSize: 224,
      focusMode: characterFocusMode,
      interactionTarget: activeBubbleTarget,
      interactionReachDistance: 144,
      isPaused: isBubblePopReacting,
      onInteractionTargetReached: handleBubbleTargetReached,
      onEngagedReached: handleEngagedReached,
    });
  stageWidthRef.current = stageSize.width;

  useEffect(() => {
    if (characterFocusMode === 'free') {
      setIsAtEngagedPosition(false);
    }
  }, [characterFocusMode]);

  useEffect(() => {
    isAwaitingAiResponseRef.current = isAwaitingAiResponse;
  }, [isAwaitingAiResponse]);

  useEffect(() => {
    isEndingConversationRef.current = isEndingConversation;
  }, [isEndingConversation]);

  useEffect(() => {
    isVoiceMonitoringEnabledRef.current = isVoiceMonitoringEnabled;
  }, [isVoiceMonitoringEnabled]);

  useEffect(() => {
    if (characterFocusMode === 'free') {
      setIsAtEngagedPosition(false);
    }
  }, [characterFocusMode]);

  useEffect(() => {
    if (
      !profileId ||
      !chatSessionId ||
      !isVoiceMonitoringEnabled ||
      isEndingConversation ||
      isSendingVoice ||
      isMonitoring
    ) {
      return;
    }

    setErrorMessage(null);
    startMonitoring().catch(() => undefined);
  }, [
    chatSessionId,
    isMonitoring,
    isEndingConversation,
    isSendingVoice,
    isVoiceMonitoringEnabled,
    profileId,
    setErrorMessage,
    startMonitoring,
  ]);

  useEffect(() => {
    if (
      utteranceCount > lastSentUtteranceCountRef.current &&
      (isAwaitingAiResponse || isCharacterSpeaking)
    ) {
      lastSentUtteranceCountRef.current = utteranceCount;
    }
  }, [isAwaitingAiResponse, isCharacterSpeaking, utteranceCount]);

  useEffect(() => {
    if (
      !profileId ||
      !chatSessionId ||
      utteranceCount === 0 ||
      utteranceCount === lastSentUtteranceCountRef.current ||
      isSendingVoiceRef.current ||
      isAwaitingAiResponse ||
      isCharacterSpeaking ||
      isEndingConversation
    ) {
      return;
    }

    const nextUtteranceCount = utteranceCount;
    const activeProfileId = profileId;
    const activeChatSessionId = chatSessionId;
    lastSentUtteranceCountRef.current = nextUtteranceCount;

    let tempWavPath: string | null = null;

    async function sendDetectedVoiceMessage() {
      try {
        isSendingVoiceRef.current = true;
        setIsSendingVoice(true);

        const wavBytes = getLastUtteranceWavBytes();
        if (
          wavBytes.byteLength <= MIN_VOICE_MESSAGE_BYTES ||
          lastUtteranceDurationMs < MIN_VOICE_MESSAGE_DURATION_MS
        ) {
          return;
        }

        tempWavPath = await writeTempWavFile(wavBytes);

        await sendConversationMessage({
          profileId: activeProfileId,
          chatSessionId: activeChatSessionId,
          audioUri: tempWavPath,
          isInterrupted: isAwaitingAiResponseRef.current,
          accessToken,
        });
        setIsAwaitingAiResponse(true);
      } catch (error) {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : '음성 메시지 전송에 실패했습니다.',
        );
      } finally {
        if (tempWavPath) {
          await deleteTempWavFile(tempWavPath);
        }
        isSendingVoiceRef.current = false;
        setIsSendingVoice(false);
      }
    }

    sendDetectedVoiceMessage().catch(() => undefined);
  }, [
    accessToken,
    chatSessionId,
    isAwaitingAiResponse,
    isCharacterSpeaking,
    isEndingConversation,
    isMonitoring,
    getLastUtteranceWavBytes,
    lastUtteranceDurationMs,
    profileId,
    setErrorMessage,
    stopMonitoring,
    utteranceCount,
  ]);

  useEffect(() => {
    if (!profileId || !chatSessionId) {
      return;
    }

    setConnectionStatus('connecting');
    setErrorMessage(null);

    const activeProfileId = profileId;
    const activeChatSessionId = chatSessionId;

    async function syncMissedMessages() {
      const latestMessageId = Math.max(
        0,
        ...useConversationStore
          .getState()
          .messages.map((message) => message.messageId),
      );
      const missedMessages: ChatConversationMessage[] = [];
      let cursor: number | null = null;
      let pageCount = 0;

      try {
        do {
          const page = await getConversationMessages({
            profileId: activeProfileId,
            chatSessionId: activeChatSessionId,
            cursor,
            size: MISSED_MESSAGES_PAGE_SIZE,
            accessToken,
          });
          const pageMissedMessages = page.messages.filter(
            (message) => message.messageId > latestMessageId,
          );

          missedMessages.push(...pageMissedMessages);
          pageCount += 1;

          if (
            !page.hasNext ||
            !page.nextCursor ||
            pageMissedMessages.length < page.messages.length ||
            pageCount >= MAX_MISSED_MESSAGE_SYNC_PAGES
          ) {
            break;
          }

          cursor = page.nextCursor;
        } while (true);

        if (missedMessages.length > 0) {
          addConversationMessages(missedMessages);
        }
      } catch {
        setErrorMessage('대화 내용을 다시 동기화하지 못했습니다.');
      }
    }

    const subscription = subscribeConversation({
      profileId: activeProfileId,
      chatSessionId: activeChatSessionId,
      accessToken,
      onInit: (initEvent) => {
        if (initEvent.character) {
          setConversationCharacter(initEvent.character);
          setCurrentEmotion(initEvent.character.defaultEmotion ?? null);
        }
        setConnectionStatus('connected');
      },
      onConversation: (event) => {
        if (event.type === 'AI_MESSAGE_FAILED') {
          setConnectionStatus('error');
          setErrorMessage(event.message);
          setIsAwaitingAiResponse(false);
          return;
        }

        const completedEvent = event as ChatConversationCompletedEvent;
        console.log('AI animation:', completedEvent.system.animation);
        addConversationPair(completedEvent.user, completedEvent.system);
        setCurrentEmotion(completedEvent.system.emotion);
        if (isWaveAnimation(completedEvent.system.animation)) {
          setGreetingAnimationKey((key) => key + 1);
        }
        if (isLaughAnimation(completedEvent.system.animation)) {
          setLaughAnimationKey((key) => key + 1);
        }
        if (isHappyJumpAnimation(completedEvent.system.animation)) {
          setHappyJumpAnimationKey((key) => key + 1);
        }
        discardPendingSpeech();
        setIsCharacterSpeaking(true);
        setIsAwaitingAiResponse(false);
        playConversationTts(completedEvent.system.tts)
          .catch(() => {
            setErrorMessage('음성 재생에 실패했습니다.');
          })
          .finally(() => {
            discardPendingSpeech();
            setIsCharacterSpeaking(false);
            if (
              isVoiceMonitoringEnabledRef.current &&
              !isEndingConversationRef.current &&
              !isSendingVoiceRef.current
            ) {
              startMonitoring().catch(() => undefined);
            }
          });
      },
      onEnd: () => {
        setConnectionStatus('disconnected');
      },
      onError: (error) => {
        setConnectionStatus('error');
        setErrorMessage(error.message);
      },
      onReconnected: () => {
        setConnectionStatus('connected');
        setErrorMessage(null);
        syncMissedMessages().catch(() => undefined);
      },
      onReconnecting: () => {
        setConnectionStatus('reconnecting');
        setErrorMessage(null);
      },
    });

    return () => {
      subscription.close();
      setIsCharacterSpeaking(false);
      stopConversationTts().catch(() => undefined);
    };
  }, [
    accessToken,
    addConversationPair,
    addConversationMessages,
    chatSessionId,
    discardPendingSpeech,
    profileId,
    setConnectionStatus,
    setConversationCharacter,
    setCurrentEmotion,
    setErrorMessage,
    startMonitoring,
  ]);

  async function handleVoiceButtonPress() {
    if (
      !profileId ||
      !chatSessionId ||
      isSendingVoice ||
      isEndingConversation
    ) {
      return;
    }

    try {
      setErrorMessage(null);

      if (isMonitoring) {
        setIsVoiceMonitoringEnabled(false);
        await stopMonitoring({ commitPendingSpeech: true });
        return;
      }

      setIsVoiceMonitoringEnabled(true);
      await startMonitoring();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : '마이크 상태를 변경하지 못했습니다.',
      );
    }
  }

  function closePinVerifyModal() {
    verifyPinMutation.reset();
    setPin('');
    setPinErrorMessage('');
    setIsPinVerifyModalVisible(false);
  }

  function handleLockPress() {
    setIsControlsLocked(true);
    setIsHistoryVisible(false);
  }

  function openUnlockPinModal() {
    if (!isControlsLocked) {
      return;
    }

    verifyPinMutation.reset();
    setPin('');
    setPinErrorMessage('');
    setIsPinVerifyModalVisible(true);
  }

  async function verifyUnlockPin(pinToVerify: string) {
    if (pinToVerify.length !== 4) {
      setPinErrorMessage('PIN 4자리를 입력해주세요.');
      return;
    }

    try {
      await verifyPinMutation.mutateAsync({ pin: pinToVerify });
      setIsControlsLocked(false);
      closePinVerifyModal();
    } catch {
      setPin('');
      setPinErrorMessage('PIN이 일치하지 않아요.');
    }
  }

  async function handleEndConversationPress() {
    if (
      isControlsLocked ||
      !profileId ||
      !chatSessionId ||
      isEndingConversation
    ) {
      return;
    }

    setIsEndingConversation(true);
    setErrorMessage(null);

    try {
      await endConversation({
        profileId,
        chatSessionId,
        accessToken,
      });

      if (isMonitoring) {
        stopMonitoring({ commitPendingSpeech: false }).catch(() => undefined);
      }

      await queryClient.invalidateQueries({
        queryKey: ['recentCharacter', profileId],
      });

      setIsCharacterSpeaking(false);
      stopConversationTts().catch(() => undefined);
      navigate('Home');
    } catch (error) {
      setErrorMessage(getEndConversationErrorMessage(error));
    } finally {
      setIsEndingConversation(false);
    }
  }

  return (
    <ConversationStage onLayout={handleStageLayout}>
      <View className="z-20 flex-row items-center justify-between">
        <Pressable
          accessibilityLabel={isControlsLocked ? '잠금 해제' : '화면 잠금'}
          accessibilityRole="button"
          className="h-16 w-16 items-center justify-center"
          onPress={isControlsLocked ? openUnlockPinModal : handleLockPress}
        >
          {isControlsLocked ? (
            <LockIcon height={32} width={32} />
          ) : (
            <UnlockIcon height={32} width={32} />
          )}
        </Pressable>

        {!isControlsLocked ? (
          <Pressable
            accessibilityLabel="대화 기록"
            accessibilityRole="button"
            className={`h-16 w-16 items-center justify-center ${
              canOpenHistory ? 'opacity-100' : 'opacity-35'
            }`}
            disabled={!canOpenHistory}
            onPress={() => setIsHistoryVisible(true)}
          >
            <MessageIcon height={24} width={24} />
          </Pressable>
        ) : null}
      </View>
      {visibleErrorMessage ? (
        <View className="mt-4 rounded-2xl bg-white px-5 py-4">
          <Text className="font-extrabold text-base text-error">
            {visibleErrorMessage}
          </Text>
        </View>
      ) : null}

      {connectionStatus === 'reconnecting' ? (
        <View className="mt-4 rounded-2xl bg-white px-5 py-4">
          <Text className="font-extrabold text-base text-black/45">
            다시 연결 중입니다...
          </Text>
        </View>
      ) : null}

      <View
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        pointerEvents="box-none"
      >
        {/* 캐릭터 이동 범위 경계선 (확인 때만 주석 해제해서 확인) */}
        {/* <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
          <View style={{
            position: 'absolute',
            top: '40%',
            left: 0,
            right: 0,
            height: 2,
            backgroundColor: 'red',
            opacity: 0.7,
          }}>
            <Text style={{ color: 'red', fontSize: 10, position: 'absolute', right: 8, top: 3 }}>
              ↑ 최상단 (40%)
            </Text>
          </View>

          <View style={{
            position: 'absolute',
            top: '80%',
            left: 0,
            right: 0,
            height: 2,
            backgroundColor: 'blue',
            opacity: 0.7,
          }}>
            <Text style={{ color: 'blue', fontSize: 10, position: 'absolute', right: 8, top: 3 }}>
              ↓ 최하단 (80%)
            </Text>
          </View>
        </View> */}
        {/* 여기까지가 임시 경계선 */}

        <BubblePlayground
          enabled={isBubbleModeEnabled}
          fieldTopRatio={DEFAULT_FIELD_TOP_RATIO}
          fieldBottomRatio={DEFAULT_FIELD_BOTTOM_RATIO}
          onTargetChange={setBubbleTarget}
          poppedBubbleId={poppedBubbleId}
        />
        <Animated.View pointerEvents="none" style={characterMotionStyle}>
          <AnimatedCharacterPreview
            character={character}
            emotion={currentEmotion}
            frameless
            bubblePopReactionDirection={bubblePopReactionDirection}
            bubblePopReactionKey={bubblePopReactionKey}
            onBubblePopReactionComplete={() => setIsBubblePopReacting(false)}
            greetingAnimationKey={greetingAnimationKey}
            happyJumpAnimationKey={happyJumpAnimationKey}
            laughAnimationKey={laughAnimationKey}
            isListening={isAtEngagedPosition && isSpeechActive}
            isThinking={isThinking}
          />
        </Animated.View>
      </View>

      {/* 레이아웃 공간 확보를 위한 투명 flex-1 뷰 */}
      <View className="flex-1" pointerEvents="none" />

      {isAwaitingAiResponse ? (
        <Text className="mb-3 text-center font-bold text-sm text-black/45">
          AI 응답을 기다리고 있어요
        </Text>
      ) : null}

      <View className="relative z-20 mb-6 h-28 items-center justify-center">
        <Pressable
          accessibilityLabel={
            isBubbleModeEnabled ? '비눗방울 끄기' : '비눗방울 켜기'
          }
          accessibilityRole="button"
          className={`absolute bottom-0 left-0 h-16 w-16 items-center justify-center rounded-full shadow-sm ${
            isBubbleModeEnabled
              ? 'border-2 border-sky-300 bg-sky-100/95'
              : 'border border-white/70 bg-white/55 opacity-75'
          }`}
          onPress={() => setIsBubbleModeEnabled((isEnabled) => !isEnabled)}
        >
          <View className="h-11 w-11 items-center justify-center">
            <BubbleGraphic size={44} />
            {isBubbleModeEnabled ? (
              <>
                <View className="absolute h-14 w-14 rounded-full border-2 border-sky-300" />
                <View className="absolute -right-2 -top-2 h-5 w-5 rounded-full border-2 border-white bg-sky-400" />
              </>
            ) : (
              <View className="absolute h-12 w-12 rounded-full bg-white/35" />
            )}
          </View>
        </Pressable>

        <Pressable
          accessibilityLabel={isMonitoring ? '음소거' : '녹음 시작'}
          accessibilityRole="button"
          className={`h-24 w-24 items-center justify-center ${
            isVoiceButtonDisabled ? 'opacity-35' : 'opacity-100'
          }`}
          disabled={isVoiceButtonDisabled}
          onPress={handleVoiceButtonPress}
        >
          <Image
            className="h-28 w-28"
            resizeMode="contain"
            source={
              isMonitoring && !isVoiceButtonDisabled ? MIC_ICON : MIC_MUTE_ICON
            }
          />
        </Pressable>

        {!isControlsLocked ? (
          <Pressable
            accessibilityLabel="대화 종료"
            accessibilityRole="button"
            className="absolute left-1/2 ml-24 h-16 w-16 items-center justify-center"
            disabled={isEndButtonDisabled}
            onPress={handleEndConversationPress}
          >
            {isEndButtonDisabled ? (
              <CallEndInactiveIcon height={56} width={56} />
            ) : (
              <CallEndIcon height={56} width={56} />
            )}
          </Pressable>
        ) : null}
      </View>
      {!isControlsLocked ? (
        <ConversationHistoryModal
          errorMessage={
            historyQuery.isError
              ? historyQuery.error instanceof Error
                ? historyQuery.error.message
                : '대화 기록을 불러오지 못했어요.'
              : null
          }
          hasNextPage={Boolean(historyQuery.hasNextPage)}
          isFetchingNextPage={historyQuery.isFetchingNextPage}
          isLoading={historyQuery.isLoading}
          messages={historyMessages}
          onClose={() => setIsHistoryVisible(false)}
          onLoadMore={() => historyQuery.fetchNextPage()}
          visible={isHistoryVisible}
        />
      ) : null}

      <PinVerifyModal
        errorMessage={pinErrorMessage}
        isVerifying={verifyPinMutation.isPending}
        onChangePin={(value) => {
          setPin(value.replace(/[^0-9]/g, '').slice(0, 4));
          setPinErrorMessage('');
        }}
        onClose={closePinVerifyModal}
        onSubmit={verifyUnlockPin}
        pin={pin}
        visible={isPinVerifyModalVisible}
      />
    </ConversationStage>
  );
}

function getEndConversationErrorMessage(error: unknown) {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    const status = error.response?.status;
    const message = error.response?.data?.message;

    if (
      status === 502 ||
      message?.includes('AI 대화 요약') ||
      message?.includes('AI 서버 응답')
    ) {
      return '요약할 대화가 없어요. 대화를 나눈 뒤 종료해 주세요.';
    }

    return message ?? '대화 세션 종료에 실패했습니다.';
  }

  return '대화 세션 종료에 실패했습니다.';
}

function ConversationHistoryModal({
  errorMessage,
  hasNextPage,
  isFetchingNextPage,
  isLoading,
  messages,
  onClose,
  onLoadMore,
  visible,
}: {
  errorMessage: string | null;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isLoading: boolean;
  messages: ConversationMessage[];
  onClose: () => void;
  onLoadMore: () => void;
  visible: boolean;
}) {
  function handleHistoryScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const offsetY = event.nativeEvent.contentOffset.y;

    if (offsetY <= 24 && hasNextPage && !isFetchingNextPage && !isLoading) {
      onLoadMore();
    }
  }
  const shouldCenterEmptyState =
    !isLoading && !errorMessage && messages.length === 0;

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View className="flex-1 bg-black/45 px-5 py-10">
        <View className="flex-1 rounded-2xl bg-white px-4 py-4">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="p-3 font-cafe text-2xl text-black">지난 대화</Text>
            <Pressable
              accessibilityRole="button"
              className="h-9 w-9 items-center justify-center rounded-full bg-background-base"
              onPress={onClose}
            >
              <Text className="font-cafe text-xl text-black/50">×</Text>
            </Pressable>
          </View>

          <ScrollView
            className="rounded-2xl bg-background-base p-4"
            contentContainerClassName={`gap-3 pb-3 ${
              shouldCenterEmptyState ? 'flex-grow justify-center' : ''
            }`}
            onScroll={handleHistoryScroll}
            scrollEventThrottle={80}
          >
            {isFetchingNextPage ? <ChatMessagesLoadingSkeleton /> : null}

            {isLoading ? (
              <ChatMessagesLoadingSkeleton />
            ) : errorMessage ? (
              <HistoryStateText isError text={errorMessage} />
            ) : messages.length === 0 ? (
              <HistoryStateText text="아직 대화 기록이 없어요" />
            ) : (
              messages.map((message) => (
                <View
                  className={`mb-1 max-w-[80%] rounded-3xl px-5 py-4 shadow-sm ${
                    message.senderType === 'USER'
                      ? 'self-end rounded-tr-sm bg-primary'
                      : 'self-start rounded-tl-sm bg-white'
                  }`}
                  key={message.messageId}
                >
                  <Text className="font-regular text-base leading-7 text-black">
                    {message.displayText ?? message.content}
                  </Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function HistoryStateText({
  isError = false,
  text,
}: {
  isError?: boolean;
  text: string;
}) {
  return (
    <View className="rounded-2xl px-5">
      <Text
        className={`text-center font-cafe text-base ${
          isError ? 'text-error' : 'text-black/45'
        }`}
      >
        {text}
      </Text>
    </View>
  );
}

function mergeMessages(
  apiMessages: ChatConversationMessage[],
  liveMessages: ConversationMessage[],
): ConversationMessage[] {
  const messageById = new Map<number, ConversationMessage>();

  [...apiMessages, ...liveMessages].forEach((message) => {
    messageById.set(message.messageId, message);
  });

  return Array.from(messageById.values()).sort(
    (left, right) => left.messageId - right.messageId,
  );
}

function isWaveAnimation(animation?: string | null) {
  if (!animation) {
    return false;
  }

  return animation.trim().toUpperCase() === 'WAVE';
}

function isLaughAnimation(animation?: string | null) {
  if (!animation) {
    return false;
  }

  const normalizedAnimation = animation.trim().toUpperCase();

  return normalizedAnimation === 'LAUGHROLL';
}

function isHappyJumpAnimation(animation?: string | null) {
  if (!animation) {
    return false;
  }

  return animation.trim().toUpperCase() === 'HAPPYJUMP';
}

export default ConversationScreen;

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import {
  Animated,
  type GestureResponderEvent,
  Image,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Reanimated, {
  Easing as ReanimatedEasing,
  interpolate as interpolateReanimated,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { endConversation } from '../../api/conversation/endConversation';
import { getConversationMessages } from '../../api/conversation/getConversationMessages';
import {
  consumePreparedConversationConnections,
  type PreparedConversationConnections,
} from '../../api/conversation/preparedConversationConnections';
import {
  openConversationPreviewWebSocket,
  type PreviewWebSocketParams,
  type PreviewWebSocketClient,
} from '../../api/conversation/previewWebSocket';
import { sendConversationMessage } from '../../api/conversation/sendConversationMessage';
import { subscribeConversation } from '../../api/conversation/subscribeConversation';
import { executeSmartThingsCommand } from '../../api/smartthings/executeSmartThingsCommand';
import {
  playConversationTts,
  stopConversationTts,
} from '../../ai/ttsAudioPlayback';
import CallEndIcon from '../../assets/icons/conversation/callEndIcon.svg';
import CallEndInactiveIcon from '../../assets/icons/conversation/callEndInactiveIcon.svg';
import LockIcon from '../../assets/icons/conversation/lockIcon.svg';
import MessageIcon from '../../assets/icons/conversation/messageIcon.svg';
import SettingIcon from '../../assets/icons/conversation/settingIcon.svg';
import UnlockIcon from '../../assets/icons/conversation/unlockIcon.svg';
import PinVerifyModal from '../../components/collection/PinVerifyModal';
import AnimatedCharacterPreview from '../../components/conversation/AnimatedCharacterPreview';
import BubblePlayground, {
  BubbleGraphic,
  type BubbleTarget,
} from '../../components/conversation/BubblePlayground';
import ConversationStage from '../../components/conversation/ConversationStage';
import SettingToggle from '../../components/mypage/SettingToggle';
import { ChatMessagesLoadingSkeleton } from '../../components/report/ReportLoadingSkeleton';
import useCharacterStageMotion, {
  DEFAULT_FIELD_TOP_RATIO,
  DEFAULT_FIELD_BOTTOM_RATIO,
} from '../../hooks/conversation/useCharacterStageMotion';
import { useVerifyPin } from '../../hooks/mypage/useVerifyPin';
import { useVADRecorder } from '../../hooks/useVADRecorder';
import { useAudioSettingsStore } from '../../store/useAudioSettingsStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useConversationStore } from '../../store/useConversationStore';
import type {
  ChatConversationCompletedEvent,
  ChatConversationMessage,
  ChatConversationTransientEvent,
  ConversationMessage,
  SubscribeConversationParams,
} from '../../types/conversation';
import type { ScreenName } from '../../types/navigation';
import type {
  SmartThingsCommandTiming,
  SmartThingsConversationCommand,
} from '../../types/smartthings';

const HISTORY_PAGE_SIZE = 20;
const MISSED_MESSAGES_PAGE_SIZE = 50;
const MAX_MISSED_MESSAGE_SYNC_PAGES = 10;
const PREVIEW_FINAL_HOLD_MS = 3000;
const PREVIEW_FINAL_GRACE_MS = 450;
const RECORDER_RECOVERY_RETRY_MS = 1200;
const MIC_ICON = require('../../assets/images/conversation/micIcon.png');
const MIC_MUTE_ICON = require('../../assets/images/conversation/micMuteICon.png');
const MASCOT_BEAR_PEEK_LOADING = require('../../assets/images/mascot/mascot-bear-peek-loading.png');
const MIN_VOICE_MESSAGE_DURATION_MS = 800;
const CONVERSATION_SURFACE_RAISE_OFFSET = 32;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const ENDING_FADE_OUT_ANIMATION_MS = 5200;
const ENDING_MASCOT_PEEK_ANIMATION_MS = 620;
const ENDING_MASCOT_MIN_DISPLAY_MS = 1200;
const ENDING_MASCOT_MIN_IMAGE_WIDTH = 280;
const ENDING_MASCOT_MAX_IMAGE_WIDTH = 420;
const ENDING_MASCOT_IMAGE_ASPECT_RATIO = 340 / 280;
const ENDING_MASCOT_BUBBLE_WIDTH = 224;
const ENDING_CHARACTER_MESSAGES = [
  '재밌었어!',
  '나 이제 자러 갈게~',
  '나랑 놀아줘서 고마워!',
  '오늘도 즐거웠어!',
];
const CONVERSATION_ERROR_GUIDE_MESSAGE = '다시 한번 말해줄래?';
const STATUS_NOTICE_DISPLAY_MS = 2400;

type ConversationStatusTone = 'ready' | 'listening' | 'waiting' | 'speaking' | 'muted' | 'error';

type ConversationStatusInfo = {
  label: string;
  detail: string;
  tone: ConversationStatusTone;
  micActive: boolean;
  pulse: boolean;
};

type ConversationScreenProps = {
  navigate: (screen: ScreenName) => void;
};

function ConversationScreen({ navigate }: ConversationScreenProps) {
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const queryClient = useQueryClient();
  const [isEndingConversation, setIsEndingConversation] = useState(false);
  const [isSendingVoice, setIsSendingVoice] = useState(false);
  const [isAwaitingAiResponse, setIsAwaitingAiResponse] = useState(false);
  const [isHistoryVisible, setIsHistoryVisible] = useState(false);
  const [isConversationSettingsVisible, setIsConversationSettingsVisible] =
    useState(false);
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
  const [now, setNow] = useState(Date.now());
  const [isEndingCurtainVisible, setIsEndingCurtainVisible] = useState(false);
  const [isEndingMascotVisible, setIsEndingMascotVisible] = useState(false);
  const [endingFocusPoint, setEndingFocusPoint] = useState({ x: 0, y: 0 });
  const [characterFieldOffset, setCharacterFieldOffset] = useState({
    x: 0,
    y: 0,
  });
  const [endingCharacterMessage, setEndingCharacterMessage] = useState(
    ENDING_CHARACTER_MESSAGES[0],
  );
  const [bubblePopReactionDirection, setBubblePopReactionDirection] = useState<
    -1 | 1
  >(1);
  const [bubblePopReactionKey, setBubblePopReactionKey] = useState(0);
  const [isBubblePopReacting, setIsBubblePopReacting] = useState(false);
  const [isAtEngagedPosition, setIsAtEngagedPosition] = useState(false);
  const [errorReactionKey, setErrorReactionKey] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [previewConnectionStatus, setPreviewConnectionStatus] =
    useState<'idle' | 'connecting' | 'connected' | 'unavailable' | 'closed'>('idle');
  const [isPreviewSpeechInProgress, setIsPreviewSpeechInProgress] =
    useState(false);
  const [isPreviewHoldVisible, setIsPreviewHoldVisible] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const lastSentUtteranceCountRef = useRef(0);
  const previewTranscriptRef = useRef('');
  const lastStablePreviewTranscriptRef = useRef('');
  const previewWebSocketRef = useRef<PreviewWebSocketClient | null>(null);
  const preparedConnectionsRef = useRef<PreparedConversationConnections | null>(null);
  const previewBubbleHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorderRecoveryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isAwaitingAiResponseRef = useRef(false);
  const isEndingConversationRef = useRef(false);
  const isSendingVoiceRef = useRef(false);
  const isVoiceMonitoringEnabledRef = useRef(true);
  const sessionStartSwitchChatSessionIdRef = useRef<string | null>(null);
  const stageWidthRef = useRef(0);
  const endingFadeProgress = useRef(new Animated.Value(0)).current;
  const endingMascotProgress = useRef(new Animated.Value(0)).current;
  const endingIrisProgress = useSharedValue(0);
  const accessToken = useAuthStore((state) => state.accessToken);
  const characterVoiceVolume = useAudioSettingsStore(
    (state) => state.characterVoiceVolume,
  );
  const setCharacterVoiceVolume = useAudioSettingsStore(
    (state) => state.setCharacterVoiceVolume,
  );
  const profileId = useConversationStore((state) => state.profileId);
  const chatSessionId = useConversationStore((state) => state.chatSessionId);
  const character = useConversationStore((state) => state.character);
  const requestedTimerMinutes = useConversationStore(
    (state) => state.requestedTimerMinutes,
  );
  const sleepTime = useConversationStore((state) => state.sleepTime);
  const startedAt = useConversationStore((state) => state.startedAt);
  const currentEmotion = useConversationStore((state) => state.currentEmotion);
  const smartThingsReadiness = useConversationStore(
    (state) => state.smartThingsReadiness,
  );
  const connectionStatus = useConversationStore(
    (state) => state.connectionStatus,
  );
  const recorder = useVADRecorder();
  const {
    discardPendingSpeech,
    drainPreviewAudioChunks,
    error: recorderError,
    getLastUtteranceFilePath,
    isMonitoring,
    isSpeechActive,
    lastCaptureMetrics,
    lastUtteranceDurationMs,
    previewAudioChunkQueueVersion,
    previewSpeechEndCount,
    previewSpeechStartCount,
    startMonitoring,
    stopMonitoring,
    utteranceCount,
  } = recorder;
  const verifyPinMutation = useVerifyPin();
  const messages = useConversationStore((state) => state.messages);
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
  const areSessionControlsDisabled = !profileId || !chatSessionId;
  const isVoiceInputTemporarilyBlocked =
    isSendingVoice || isAwaitingAiResponse || isCharacterSpeaking;
  const isVoiceButtonDisabled =
    areSessionControlsDisabled || isEndingConversation;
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
  const shouldShowPreviewBubble =
    (isSpeechActive ||
      isPreviewSpeechInProgress ||
      isSendingVoice ||
      isPreviewHoldVisible) &&
    !isCharacterSpeaking;
  const conversationStatus = getConversationStatusInfo({
    connectionStatus,
    isAwaitingAiResponse,
    isCharacterSpeaking,
    isEndingConversation,
    isMonitoring,
    isSendingVoice,
    isSpeechActive,
    isVoiceMonitoringEnabled,
    previewConnectionStatus,
    recorderError,
  });
  const remainingSeconds =
    requestedTimerMinutes !== null && startedAt !== null
      ? Math.max(
          0,
          requestedTimerMinutes * SECONDS_PER_MINUTE -
            Math.floor((now - startedAt) / MS_PER_SECOND),
        )
      : null;
  const remainingTimeText =
    remainingSeconds !== null
      ? formatRemainingConversationTime(remainingSeconds)
      : null;
  const activeBubbleTarget =
    characterFocusMode === 'free' &&
    !isBubblePopReacting &&
    !isEndingConversation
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
  const showConversationErrorGuide = useCallback(() => {
    setErrorMessage(CONVERSATION_ERROR_GUIDE_MESSAGE);
    setErrorReactionKey((key) => key + 1);
  }, [setErrorMessage]);
  const endPreviewSpeechIfNeeded = useCallback(() => {
    previewWebSocketRef.current?.sendSpeechEnd();
  }, []);
  const holdPreviewBubble = useCallback(() => {
    const transcript =
      previewTranscriptRef.current.trim() ||
      lastStablePreviewTranscriptRef.current.trim();
    if (!transcript) {
      setIsPreviewHoldVisible(false);
      setIsPreviewSpeechInProgress(false);
      setLiveTranscript('');
      return;
    }

    if (previewBubbleHideTimerRef.current) {
      clearTimeout(previewBubbleHideTimerRef.current);
      previewBubbleHideTimerRef.current = null;
    }

    setIsPreviewHoldVisible(true);
    setLiveTranscript(transcript);
    previewBubbleHideTimerRef.current = setTimeout(() => {
      previewBubbleHideTimerRef.current = null;
      setIsPreviewHoldVisible(false);
      previewTranscriptRef.current = '';
      lastStablePreviewTranscriptRef.current = '';
      setLiveTranscript('');
    }, PREVIEW_FINAL_HOLD_MS);
  }, []);
  const schedulePreviewHold = useCallback(
    (delayMs = PREVIEW_FINAL_GRACE_MS) => {
      if (previewBubbleHideTimerRef.current) {
        clearTimeout(previewBubbleHideTimerRef.current);
        previewBubbleHideTimerRef.current = null;
      }

      previewBubbleHideTimerRef.current = setTimeout(() => {
        previewBubbleHideTimerRef.current = null;
        holdPreviewBubble();
      }, delayMs);
    },
    [holdPreviewBubble],
  );
  const showStatusNotice = useCallback((message: string) => {
    setStatusNotice(message);
    if (statusNoticeTimerRef.current) {
      clearTimeout(statusNoticeTimerRef.current);
    }
    statusNoticeTimerRef.current = setTimeout(() => {
      statusNoticeTimerRef.current = null;
      setStatusNotice(null);
    }, STATUS_NOTICE_DISPLAY_MS);
  }, []);
  const {
    characterMotionStyle,
    getCurrentCharacterSnapshot,
    handleStageLayout,
    stageSize,
  } = useCharacterStageMotion({
    characterSize: 224,
    focusMode: characterFocusMode,
    interactionTarget: activeBubbleTarget,
    interactionReachDistance: 144,
    isPaused: isBubblePopReacting || isEndingConversation,
    onInteractionTargetReached: handleBubbleTargetReached,
    onEngagedReached: handleEngagedReached,
  });
  stageWidthRef.current = stageSize.width;
  const handleCharacterFieldLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { height, width, x, y } = event.nativeEvent.layout;
      setCharacterFieldOffset({ x, y });
      handleStageLayout(event);
      stageWidthRef.current = width;
      if (!endingFocusPoint.x && !endingFocusPoint.y) {
        setEndingFocusPoint({ x: x + width * 0.5, y: y + height * 0.66 });
      }
    },
    [endingFocusPoint.x, endingFocusPoint.y, handleStageLayout],
  );
  const endingFallbackFocusPoint = {
    x: characterFieldOffset.x + stageSize.width * 0.5,
    y: characterFieldOffset.y + stageSize.height * 0.66,
  };
  const activeEndingFocusPoint =
    endingFocusPoint.x || endingFocusPoint.y
      ? endingFocusPoint
      : endingFallbackFocusPoint;
  const endingInitialRadius = Math.ceil(
    Math.max(
      Math.hypot(activeEndingFocusPoint.x, activeEndingFocusPoint.y),
      Math.hypot(
        stageSize.width - activeEndingFocusPoint.x,
        activeEndingFocusPoint.y,
      ),
      Math.hypot(
        activeEndingFocusPoint.x,
        stageSize.height - activeEndingFocusPoint.y,
      ),
      Math.hypot(
        stageSize.width - activeEndingFocusPoint.x,
        stageSize.height - activeEndingFocusPoint.y,
      ),
    ) + 24,
  );
  const endingIrisBorderWidth = endingInitialRadius + 24;
  const endingIrisStyle = useAnimatedStyle(() => {
    const holeRadius = interpolateReanimated(
      endingIrisProgress.value,
      [0, 0.86, 1],
      [endingInitialRadius, 64, 0],
    );
    const outerRadius = holeRadius + endingIrisBorderWidth;
    const size = outerRadius * 2;

    return {
      borderRadius: outerRadius,
      borderWidth: endingIrisBorderWidth,
      height: size,
      left: activeEndingFocusPoint.x - outerRadius,
      top: activeEndingFocusPoint.y - outerRadius,
      width: size,
    };
  });
  const endingCharacterBubbleStyle = {
    opacity: endingFadeProgress.interpolate({
      inputRange: [0, 0.1, 0.7, 0.86],
      outputRange: [0, 1, 1, 0],
    }),
    transform: [
      {
        translateY: endingFadeProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [8, -10],
        }),
      },
    ],
  };
  const endingMascotStyle = {
    opacity: endingMascotProgress,
    transform: [
      {
        translateX: endingMascotProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [160, 0],
        }),
      },
      {
        scale: endingMascotProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [0.96, 1],
        }),
      },
    ],
  };
  const endingMascotBubbleStyle = {
    opacity: endingMascotProgress,
    transform: [
      {
        translateY: endingMascotProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [8, 0],
        }),
      },
    ],
  };
  const endingMascotLayout = useMemo(() => {
    const mascotImageWidth = clampNumber(
      windowWidth * 0.78,
      ENDING_MASCOT_MIN_IMAGE_WIDTH,
      ENDING_MASCOT_MAX_IMAGE_WIDTH,
    );
    const mascotImageHeight =
      mascotImageWidth * ENDING_MASCOT_IMAGE_ASPECT_RATIO;
    const mascotRightOffset = -mascotImageWidth * 0.36;
    const mascotContainerWidth =
      mascotImageWidth + ENDING_MASCOT_BUBBLE_WIDTH * 0.62;
    const mascotContainerHeight = mascotImageHeight + 24;

    return {
      bubble: {
        width: ENDING_MASCOT_BUBBLE_WIDTH,
      },
      container: {
        bottom: clampNumber(windowHeight * 0.07, 36, 72),
        height: mascotContainerHeight,
        right: mascotRightOffset,
        width: mascotContainerWidth,
      },
      image: {
        height: mascotImageHeight,
        width: mascotImageWidth,
      },
    };
  }, [windowHeight, windowWidth]);

  useEffect(() => {
    if (characterFocusMode === 'free') {
      setIsAtEngagedPosition(false);
    }
  }, [characterFocusMode]);

  useEffect(() => {
    if (isControlsLocked || isEndingConversation) {
      setIsConversationSettingsVisible(false);
    }
  }, [isControlsLocked, isEndingConversation]);

  useEffect(() => {
    if (recorderError) {
      showConversationErrorGuide();
    }
  }, [recorderError, showConversationErrorGuide]);

  useEffect(() => {
    if (recorderRecoveryTimerRef.current) {
      clearTimeout(recorderRecoveryTimerRef.current);
      recorderRecoveryTimerRef.current = null;
    }

    if (
      !recorderError ||
      recorderError.includes('권한') ||
      !profileId ||
      !chatSessionId ||
      !isVoiceMonitoringEnabled ||
      isEndingConversation ||
      isSendingVoice ||
      isAwaitingAiResponse ||
      isCharacterSpeaking ||
      isMonitoring
    ) {
      return;
    }

    showStatusNotice('잠깐만 다시 들어볼게요');
    recorderRecoveryTimerRef.current = setTimeout(() => {
      recorderRecoveryTimerRef.current = null;
      startMonitoring().catch(() => undefined);
    }, RECORDER_RECOVERY_RETRY_MS);

    return () => {
      if (recorderRecoveryTimerRef.current) {
        clearTimeout(recorderRecoveryTimerRef.current);
        recorderRecoveryTimerRef.current = null;
      }
    };
  }, [
    chatSessionId,
    isAwaitingAiResponse,
    isCharacterSpeaking,
    isEndingConversation,
    isMonitoring,
    isSendingVoice,
    isVoiceMonitoringEnabled,
    profileId,
    recorderError,
    showStatusNotice,
    startMonitoring,
  ]);

  useEffect(() => {
    isAwaitingAiResponseRef.current = isAwaitingAiResponse;
  }, [isAwaitingAiResponse]);

  const playSystemResponse = useCallback(
    (
      system:
        | ChatConversationCompletedEvent['system']
        | ChatConversationTransientEvent['system'],
    ) => {
      const smartThingsCommands = system.smartThingsCommands ?? [];
      console.log('AI animation:', system.animation);
      setCurrentEmotion(system.emotion);
      if (isWaveAnimation(system.animation)) {
        setGreetingAnimationKey((key) => key + 1);
      }
      if (isLaughAnimation(system.animation)) {
        setLaughAnimationKey((key) => key + 1);
      }
      if (isHappyJumpAnimation(system.animation)) {
        setHappyJumpAnimationKey((key) => key + 1);
      }
      endPreviewSpeechIfNeeded();
      discardPendingSpeech();
      setIsCharacterSpeaking(true);
      setIsAwaitingAiResponse(false);
      runSmartThingsCommands(smartThingsCommands, 'BEFORE_SPEECH', accessToken)
        .catch(() => undefined)
        .finally(() => {
          stopMonitoring({ commitPendingSpeech: false })
            .catch(() => undefined)
            .finally(() => {
              discardPendingSpeech();
              playConversationTts(system.tts)
                .catch(() => {
                  showConversationErrorGuide();
                })
                .finally(() => {
                  runSmartThingsCommands(
                    smartThingsCommands,
                    'AFTER_SPEECH',
                    accessToken,
                  )
                    .catch(() => undefined)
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
                });
            });
        });
    },
    [
      accessToken,
      discardPendingSpeech,
      endPreviewSpeechIfNeeded,
      setCurrentEmotion,
      showConversationErrorGuide,
      startMonitoring,
      stopMonitoring,
    ],
  );

  useEffect(() => {
    isEndingConversationRef.current = isEndingConversation;
  }, [isEndingConversation]);

  useEffect(() => {
    isVoiceMonitoringEnabledRef.current = isVoiceMonitoringEnabled;
  }, [isVoiceMonitoringEnabled]);

  useEffect(() => {
    if (
      !chatSessionId ||
      smartThingsReadiness?.commandAvailable !== true ||
      sessionStartSwitchChatSessionIdRef.current === chatSessionId
    ) {
      return;
    }

    sessionStartSwitchChatSessionIdRef.current = chatSessionId;
    runSmartThingsSwitchCommand(true, accessToken).catch(() => undefined);
  }, [accessToken, chatSessionId, smartThingsReadiness?.commandAvailable]);

  useEffect(() => {
    if (!profileId || !chatSessionId) {
      previewWebSocketRef.current?.close();
      previewWebSocketRef.current = null;
      previewTranscriptRef.current = '';
      lastStablePreviewTranscriptRef.current = '';
      setLiveTranscript('');
      return;
    }

    if (!preparedConnectionsRef.current) {
      preparedConnectionsRef.current = consumePreparedConversationConnections({
        chatSessionId,
        profileId,
      });
    }

    const previewHandlers: Partial<PreviewWebSocketParams> = {
      onError: () => {
        setPreviewConnectionStatus('unavailable');
      },
      onPreview: (event) => {
        const transcript = event.transcript.trim();
        if (!transcript) {
          return;
        }

        previewTranscriptRef.current = transcript;
        lastStablePreviewTranscriptRef.current = transcript;
        setLiveTranscript(transcript);
      },
      onStatusChange: setPreviewConnectionStatus,
    };
    const previewClient =
      preparedConnectionsRef.current?.previewClient ??
      openConversationPreviewWebSocket({
        profileId,
        chatSessionId,
        accessToken,
        ...previewHandlers,
      });

    previewClient.updateHandlers(previewHandlers);
    previewWebSocketRef.current = previewClient;

    return () => {
      previewClient.close();
      if (previewBubbleHideTimerRef.current) {
        clearTimeout(previewBubbleHideTimerRef.current);
        previewBubbleHideTimerRef.current = null;
      }
      if (previewWebSocketRef.current === previewClient) {
        previewWebSocketRef.current = null;
      }
      previewTranscriptRef.current = '';
      lastStablePreviewTranscriptRef.current = '';
    };
  }, [accessToken, chatSessionId, profileId]);

  useEffect(() => {
    return () => {
      if (recorderRecoveryTimerRef.current) {
        clearTimeout(recorderRecoveryTimerRef.current);
        recorderRecoveryTimerRef.current = null;
      }
      if (statusNoticeTimerRef.current) {
        clearTimeout(statusNoticeTimerRef.current);
        statusNoticeTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (previewSpeechStartCount === 0) {
      return;
    }

    if (previewBubbleHideTimerRef.current) {
      clearTimeout(previewBubbleHideTimerRef.current);
      previewBubbleHideTimerRef.current = null;
    }
    previewTranscriptRef.current = '';
    lastStablePreviewTranscriptRef.current = '';
    setIsPreviewSpeechInProgress(false);
    setIsPreviewHoldVisible(false);
    setLiveTranscript('');
    previewWebSocketRef.current?.sendSpeechStart();
    setIsPreviewSpeechInProgress(true);
  }, [previewSpeechStartCount]);

  useEffect(() => {
    drainPreviewAudioChunks().forEach((chunk) => {
      previewWebSocketRef.current?.sendAudioChunk(chunk);
    });
  }, [drainPreviewAudioChunks, previewAudioChunkQueueVersion]);

  useEffect(() => {
    if (previewSpeechEndCount === 0) {
      return;
    }

    previewWebSocketRef.current?.sendSpeechEnd();
    setIsPreviewSpeechInProgress(false);
    schedulePreviewHold();
  }, [previewSpeechEndCount, schedulePreviewHold]);

  useEffect(() => {
    if (utteranceCount === 0) {
      return;
    }

    if (lastCaptureMetrics?.finalizationReason === 'max_duration') {
      showStatusNotice('이야기가 길어서 여기까지 먼저 들어줄게요.');
    }
  }, [lastCaptureMetrics?.finalizationReason, showStatusNotice, utteranceCount]);

  useEffect(() => {
    if (requestedTimerMinutes === null || startedAt === null) {
      return;
    }

    setNow(Date.now());

    const timerId = setInterval(() => {
      setNow(Date.now());
    }, MS_PER_SECOND);

    return () => clearInterval(timerId);
  }, [requestedTimerMinutes, startedAt]);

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
      isAwaitingAiResponse ||
      isCharacterSpeaking ||
      isMonitoring
    ) {
      return;
    }

    setErrorMessage(null);
    startMonitoring().catch(() => undefined);
  }, [
    chatSessionId,
    isMonitoring,
    isAwaitingAiResponse,
    isCharacterSpeaking,
    isEndingConversation,
    isSendingVoice,
    isVoiceMonitoringEnabled,
    profileId,
    setErrorMessage,
    startMonitoring,
  ]);

  useEffect(() => {
    if (!isMonitoring || (!isAwaitingAiResponse && !isCharacterSpeaking)) {
      return;
    }

    endPreviewSpeechIfNeeded();
    discardPendingSpeech();
    stopMonitoring({ commitPendingSpeech: false }).catch(() => undefined);
  }, [
    discardPendingSpeech,
    endPreviewSpeechIfNeeded,
    isAwaitingAiResponse,
    isCharacterSpeaking,
    isMonitoring,
    stopMonitoring,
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

    async function sendDetectedVoiceMessage() {
      try {
        isSendingVoiceRef.current = true;
        setIsSendingVoice(true);

        const utteranceFilePath = getLastUtteranceFilePath();
        if (
          !utteranceFilePath ||
          lastUtteranceDurationMs < MIN_VOICE_MESSAGE_DURATION_MS
        ) {
          return;
        }

        await sendConversationMessage({
          profileId: activeProfileId,
          chatSessionId: activeChatSessionId,
          audioUri: utteranceFilePath,
          isInterrupted: isAwaitingAiResponseRef.current,
          smartThingsAvailable:
            smartThingsReadiness?.commandAvailable === true,
          sleepTime,
          accessToken,
        });
        if (isEndingConversationRef.current) {
          return;
        }

        setIsAwaitingAiResponse(true);
      } catch {
        if (isEndingConversationRef.current) {
          return;
        }

        showConversationErrorGuide();
      } finally {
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
    getLastUtteranceFilePath,
    lastUtteranceDurationMs,
    profileId,
    setErrorMessage,
    showConversationErrorGuide,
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
        showConversationErrorGuide();
      }
    }

    if (!preparedConnectionsRef.current) {
      preparedConnectionsRef.current = consumePreparedConversationConnections({
        chatSessionId: activeChatSessionId,
        profileId: activeProfileId,
      });
    }

    const subscriptionHandlers: SubscribeConversationParams = {
      profileId: activeProfileId,
      chatSessionId: activeChatSessionId,
      accessToken,
      onInit: (initEvent) => {
        if (initEvent.character) {
          setConversationCharacter(initEvent.character);
          setCurrentEmotion(initEvent.character.defaultEmotion ?? null);
        }
        setConnectionStatus('connected');
        setErrorMessage(null);
      },
      onConversation: (event) => {
        if (isEndingConversationRef.current) {
          return;
        }

        if (event.type === 'AI_MESSAGE_FAILED') {
          showConversationErrorGuide();
          setIsAwaitingAiResponse(false);
          return;
        }

        if (event.type === 'AI_MESSAGE_TRANSIENT') {
          const transientEvent = event as ChatConversationTransientEvent;
          playSystemResponse(transientEvent.system);
          return;
        }

        const completedEvent = event as ChatConversationCompletedEvent;
        addConversationPair(completedEvent.user, completedEvent.system);
        playSystemResponse(completedEvent.system);
      },
      onEnd: () => {
        setConnectionStatus('disconnected');
      },
      onError: () => {
        setConnectionStatus('error');
        showConversationErrorGuide();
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
    };
    const subscription =
      preparedConnectionsRef.current?.sseSubscription ??
      subscribeConversation(subscriptionHandlers);

    subscription.updateHandlers?.(subscriptionHandlers);
    if (preparedConnectionsRef.current?.sseSubscription === subscription) {
      setConnectionStatus('connected');
    }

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
    endPreviewSpeechIfNeeded,
    playSystemResponse,
    profileId,
    setConnectionStatus,
    setConversationCharacter,
    setCurrentEmotion,
    setErrorMessage,
    showConversationErrorGuide,
    smartThingsReadiness?.commandAvailable,
    startMonitoring,
    stopMonitoring,
  ]);

  async function handleVoiceButtonPress() {
    if (
      !profileId ||
      !chatSessionId ||
      isEndingConversation
    ) {
      return;
    }

    if (isCharacterSpeaking) {
      showStatusNotice('친구가 말할 차례예요. 잠깐만 들어볼까요?');
      return;
    }

    if (isSendingVoice || isAwaitingAiResponse) {
      showStatusNotice('친구가 생각하고 있어요. 조금만 기다려요!');
      return;
    }

    try {
      setErrorMessage(null);

      if (isMonitoring) {
        setIsVoiceMonitoringEnabled(false);
        endPreviewSpeechIfNeeded();
        schedulePreviewHold();
        await stopMonitoring({ commitPendingSpeech: true });
        return;
      }

      setIsVoiceMonitoringEnabled(true);
      await startMonitoring();
    } catch {
      showConversationErrorGuide();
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

  const beginConversationEnd = useCallback(async () => {
    if (!profileId || !chatSessionId || isEndingConversation) {
      return;
    }

    setIsEndingConversation(true);
    isEndingConversationRef.current = true;
    setErrorMessage(null);
    setIsHistoryVisible(false);
    setIsBubbleModeEnabled(false);
    holdPreviewBubble();
    setIsAwaitingAiResponse(false);
    setIsCharacterSpeaking(false);
    setEndingCharacterMessage(getRandomEndingCharacterMessage());
    const characterSnapshot = await getCurrentCharacterSnapshot();
    setEndingFocusPoint({
      x: characterFieldOffset.x + characterSnapshot.x,
      y: characterFieldOffset.y + characterSnapshot.y,
    });
    setIsEndingCurtainVisible(true);
    setIsEndingMascotVisible(false);
    endingFadeProgress.setValue(0);
    endingMascotProgress.setValue(0);
    endingIrisProgress.value = 0;
    setGreetingAnimationKey((key) => key + 1);

    if (isMonitoring) {
      endPreviewSpeechIfNeeded();
      stopMonitoring({ commitPendingSpeech: false }).catch(() => undefined);
    }
    endPreviewSpeechIfNeeded();
    previewWebSocketRef.current?.close();
    previewWebSocketRef.current = null;
    setPreviewConnectionStatus('closed');
    discardPendingSpeech();
    stopConversationTts().catch(() => undefined);

    try {
      const smartThingsSwitchOffPromise =
        smartThingsReadiness?.commandAvailable === true
          ? runSmartThingsSwitchCommand(false, accessToken).catch(() => undefined)
          : Promise.resolve();
      const closeSessionPromise = endConversation({
        profileId,
        chatSessionId,
        accessToken,
      })
        .then(() =>
          queryClient.invalidateQueries({
            queryKey: ['recentCharacter', profileId],
          }),
        )
        .catch(() => undefined);
      await Promise.all([
        runAnimatedTiming(endingFadeProgress, {
          duration: ENDING_FADE_OUT_ANIMATION_MS,
          toValue: 1,
          useNativeDriver: true,
        }),
        runSharedTiming(endingIrisProgress, ENDING_FADE_OUT_ANIMATION_MS, 1),
      ]);
      setIsEndingMascotVisible(true);
      await Promise.all([
        runAnimatedTiming(endingMascotProgress, {
          duration: ENDING_MASCOT_PEEK_ANIMATION_MS,
          toValue: 1,
          useNativeDriver: true,
        }),
        smartThingsSwitchOffPromise,
        closeSessionPromise,
        wait(ENDING_MASCOT_MIN_DISPLAY_MS),
      ]);
      navigate('Home');
    } catch {
      navigate('Home');
    } finally {
      setIsEndingConversation(false);
    }
  }, [
    accessToken,
    chatSessionId,
    characterFieldOffset.x,
    characterFieldOffset.y,
    discardPendingSpeech,
    endingFadeProgress,
    endingIrisProgress,
    endingMascotProgress,
    getCurrentCharacterSnapshot,
    isEndingConversation,
    isMonitoring,
    navigate,
    profileId,
    queryClient,
    smartThingsReadiness?.commandAvailable,
    endPreviewSpeechIfNeeded,
    holdPreviewBubble,
    setErrorMessage,
    stopMonitoring,
  ]);

  useEffect(() => {
    if (
      remainingSeconds !== 0 ||
      isEndingConversation ||
      !profileId ||
      !chatSessionId
    ) {
      return;
    }

    beginConversationEnd().catch(() => undefined);
  }, [
    beginConversationEnd,
    chatSessionId,
    isEndingConversation,
    profileId,
    remainingSeconds,
  ]);

  function handleEndConversationPress() {
    if (isControlsLocked) {
      return;
    }

    beginConversationEnd().catch(() => undefined);
  }

  return (
    <ConversationStage onLayout={handleCharacterFieldLayout}>
      <View className="z-20 flex-row items-start justify-between">
        <Pressable
          accessibilityLabel={isControlsLocked ? '잠금 해제' : '화면 잠금'}
          accessibilityRole="button"
          className="h-16 w-16 items-center justify-center"
          disabled={isEndingConversation}
          onPress={isControlsLocked ? openUnlockPinModal : handleLockPress}
        >
          {isControlsLocked ? (
            <LockIcon height={32} width={32} />
          ) : (
            <UnlockIcon height={32} width={32} />
          )}
        </Pressable>

        {!isControlsLocked ? (
          <View className="items-center">
            <Pressable
              accessibilityLabel="대화 설정"
              accessibilityRole="button"
              className={`h-12 w-16 items-center justify-center ${
                isEndingConversation ? 'opacity-35' : 'opacity-100'
              }`}
              disabled={isEndingConversation}
              onPress={() =>
                setIsConversationSettingsVisible((isVisible) => !isVisible)
              }
            >
              <SettingIcon height={24} width={24} />
            </Pressable>
            <Pressable
              accessibilityLabel="대화 기록"
              accessibilityRole="button"
              className={`h-12 w-16 items-center justify-center ${
                canOpenHistory ? 'opacity-100' : 'opacity-35'
              }`}
              disabled={!canOpenHistory || isEndingConversation}
              onPress={() => setIsHistoryVisible(true)}
            >
              <MessageIcon height={24} width={24} />
            </Pressable>
          </View>
        ) : null}
      </View>
      {isConversationSettingsVisible ? (
        <>
          <Pressable
            accessibilityLabel="대화 설정 닫기"
            className="absolute inset-0 z-30"
            onPress={() => setIsConversationSettingsVisible(false)}
          />
          <ConversationAudioSettingsPopover
            characterVoiceVolume={characterVoiceVolume}
            onChangeCharacterVoiceVolume={setCharacterVoiceVolume}
          />
        </>
      ) : null}
      {!isControlsLocked && remainingTimeText ? (
        <View className="absolute left-0 right-0 top-6 z-10 items-center">
          <View className="rounded-full bg-white/90 px-5 py-2 shadow-sm">
            <Text className="text-base font-extrabold text-black/70">
              남은 시간 {remainingTimeText}
            </Text>
          </View>
        </View>
      ) : null}
      {connectionStatus === 'reconnecting' ? (
        <View className="mt-4 rounded-2xl bg-white px-5 py-4">
          <Text className="text-base font-extrabold text-black/45">
            다시 연결 중입니다...
          </Text>
        </View>
      ) : null}

      <View style={styles.characterFieldOverlay} pointerEvents="box-none">
        {/* 캐릭터 이동 범위 경계선 확인용 디버그 오버레이 */}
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
              위쪽 경계(40%)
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
              아래쪽 경계(80%)
            </Text>
          </View>
        </View> */}
        {/* 여기까지가 임시 디버그 경계선 */}

        <BubblePlayground
          enabled={isBubbleModeEnabled && !isEndingConversation}
          fieldTopRatio={DEFAULT_FIELD_TOP_RATIO}
          fieldBottomRatio={DEFAULT_FIELD_BOTTOM_RATIO}
          onTargetChange={setBubbleTarget}
          poppedBubbleId={poppedBubbleId}
        />
        {shouldShowPreviewBubble ? (
          <View pointerEvents="none" style={styles.previewBubble}>
            <View style={styles.previewBubbleTail} />
            <Text style={styles.previewBubbleText}>{liveTranscript || '...'}</Text>
          </View>
        ) : null}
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
            errorReactionKey={isEndingConversation ? 0 : errorReactionKey}
            errorReactionMessage={CONVERSATION_ERROR_GUIDE_MESSAGE}
            isListening={
              !isEndingConversation && isAtEngagedPosition && isSpeechActive
            }
            isThinking={!isEndingConversation && isThinking}
          />
        </Animated.View>
      </View>
      {isEndingCurtainVisible ? (
        <View className="absolute inset-0 z-40" pointerEvents="auto">
          <Reanimated.View
            pointerEvents="none"
            style={[styles.endingIrisOverlay, endingIrisStyle]}
          />
          {shouldShowPreviewBubble ? (
            <View pointerEvents="none" style={styles.previewBubble}>
              <View style={styles.previewBubbleTail} />
              <Text style={styles.previewBubbleText}>{liveTranscript || '...'}</Text>
            </View>
          ) : null}
          {!isEndingMascotVisible ? (
            <Animated.View
              className="absolute z-50"
              pointerEvents="none"
              style={[
                endingCharacterBubbleStyle,
                {
                  top: Math.max(40, activeEndingFocusPoint.y - 145),
                  left: Math.max(12, activeEndingFocusPoint.x - 120),
                },
              ]}
            >
              <View className="rounded-3xl border border-white/70 bg-white/95 px-5 py-3 shadow-sm">
                <Text className="text-center font-cafe text-lg leading-6 text-[#3F5F2C]">
                  {endingCharacterMessage}
                </Text>
                <View style={styles.endingBubbleTailBorder} />
                <View style={styles.endingBubbleTailFill} />
              </View>
            </Animated.View>
          ) : (
            <Animated.View
              className="absolute z-50"
              pointerEvents="none"
              style={[
                endingMascotStyle,
                styles.endingMascotContainer,
                endingMascotLayout.container,
              ]}
            >
              <Animated.View
                className="absolute left-0 top-6 z-20"
                style={[
                  styles.endingMascotBubble,
                  endingMascotBubbleStyle,
                  endingMascotLayout.bubble,
                ]}
              >
                <View className="rounded-3xl border border-white/70 bg-white/95 px-5 py-3 shadow-sm">
                  <Text className="text-center font-cafe text-xl leading-7 text-[#3F5F2C]">
                    다음에 또 봐!
                  </Text>
                  <View style={styles.endingMascotBubbleTailBorder} />
                  <View style={styles.endingMascotBubbleTailFill} />
                </View>
              </Animated.View>
              <Image
                resizeMode="contain"
                source={MASCOT_BEAR_PEEK_LOADING}
                style={[styles.endingMascotImage, endingMascotLayout.image]}
              />
            </Animated.View>
          )}
        </View>
      ) : null}

      {/* 레이아웃 공간 확보를 위한 투명 flex-1 뷰 */}
      <View className="flex-1" pointerEvents="none" />

      {isAwaitingAiResponse && !isEndingConversation ? (
        <Text
          className="mb-3 text-center text-sm font-bold text-black/45"
          style={styles.raisedConversationSurface}
        >
          AI 응답을 기다리고 있어요
        </Text>
      ) : null}

      {!isEndingConversation ? (
        <View
          className="relative z-20 mb-6 h-28 w-full items-center justify-center"
          style={styles.raisedConversationSurface}
        >
          <View className="w-80 flex-row items-center justify-between">
            <View className="h-16 w-16 items-center justify-center">
              <Pressable
                accessibilityLabel={
                  isBubbleModeEnabled ? '비눗방울 끄기' : '비눗방울 켜기'
                }
                accessibilityRole="button"
                className={`h-16 w-16 items-center justify-center rounded-full shadow-sm ${
                  isBubbleModeEnabled
                    ? 'border-2 border-sky-300 bg-sky-100/95'
                    : 'border border-white/70 bg-white/55 opacity-75'
                }`}
                disabled={isEndingConversation}
                onPress={() =>
                  setIsBubbleModeEnabled((isEnabled) => !isEnabled)
                }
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
            </View>

            <View className="h-24 w-24 items-center justify-center">
              <Pressable
                accessibilityLabel={conversationStatus.label}
                accessibilityRole="button"
                className={`h-24 w-24 items-center justify-center ${
                  isVoiceButtonDisabled ? 'opacity-35' : 'opacity-100'
                }`}
                disabled={isVoiceButtonDisabled}
                onPress={handleVoiceButtonPress}
              >
                {conversationStatus.pulse ? (
                  <View pointerEvents="none" style={styles.micPulseRing} />
                ) : null}
                {isVoiceInputTemporarilyBlocked ? (
                  <View pointerEvents="none" style={styles.micWaitBadge}>
                    <Text style={styles.micWaitBadgeText}>!</Text>
                  </View>
                ) : null}
                <Image
                  className="h-28 w-28"
                  resizeMode="contain"
                  source={
                    conversationStatus.micActive && !isVoiceButtonDisabled
                      ? MIC_ICON
                      : MIC_MUTE_ICON
                  }
                />
              </Pressable>
            </View>

            <View className="h-16 w-16 items-center justify-center">
              {!isControlsLocked ? (
                <Pressable
                  accessibilityLabel="대화 종료"
                  accessibilityRole="button"
                  className="h-16 w-16 items-center justify-center"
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
          </View>
          <View
            className="absolute left-0 right-0 top-24 items-center"
            pointerEvents="none"
          >
            <ConversationStatusPill
              info={conversationStatus}
              notice={statusNotice}
            />
          </View>
        </View>
      ) : (
        <View
          className="mb-6 h-28"
          pointerEvents="none"
          style={styles.raisedConversationSurface}
        />
      )}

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

function formatRemainingConversationTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function getRandomEndingCharacterMessage() {
  return ENDING_CHARACTER_MESSAGES[
    Math.floor(Math.random() * ENDING_CHARACTER_MESSAGES.length)
  ];
}

function runAnimatedTiming(
  value: Animated.Value,
  config: Animated.TimingAnimationConfig,
) {
  return new Promise<void>((resolve) => {
    Animated.timing(value, config).start(() => resolve());
  });
}

function runSharedTiming(
  value: SharedValue<number>,
  duration: number,
  toValue: number,
) {
  return new Promise<void>((resolve) => {
    value.value = withTiming(
      toValue,
      {
        duration,
        easing: ReanimatedEasing.out(ReanimatedEasing.cubic),
      },
      (finished) => {
        if (finished) {
          runOnJS(resolve)();
        }
      },
    );
  });
}

function wait(duration: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, duration);
  });
}

function clampNumber(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getConversationStatusInfo({
  connectionStatus,
  isAwaitingAiResponse,
  isCharacterSpeaking,
  isEndingConversation,
  isMonitoring,
  isSendingVoice,
  isSpeechActive,
  isVoiceMonitoringEnabled,
  previewConnectionStatus,
  recorderError,
}: {
  connectionStatus: string;
  isAwaitingAiResponse: boolean;
  isCharacterSpeaking: boolean;
  isEndingConversation: boolean;
  isMonitoring: boolean;
  isSendingVoice: boolean;
  isSpeechActive: boolean;
  isVoiceMonitoringEnabled: boolean;
  previewConnectionStatus: string;
  recorderError: string | null;
}): ConversationStatusInfo {
  if (isEndingConversation) {
    return {
      label: '대화를 마무리하고 있어요',
      detail: '조금만 기다려 주세요.',
      tone: 'waiting',
      micActive: false,
      pulse: false,
    };
  }

  if (recorderError) {
    return {
      label: '마이크 확인 중',
      detail: '잠깐만 다시 들어볼게요.',
      tone: 'error',
      micActive: false,
      pulse: false,
    };
  }

  if (connectionStatus === 'error') {
    return {
      label: '연결 확인 중',
      detail: '친구와 다시 손잡고 있어요.',
      tone: 'waiting',
      micActive: false,
      pulse: false,
    };
  }

  if (connectionStatus === 'reconnecting') {
    return {
      label: '다시 연결 중',
      detail: '연결되면 바로 들을게요.',
      tone: 'waiting',
      micActive: false,
      pulse: false,
    };
  }

  if (isCharacterSpeaking) {
    return {
      label: '친구 말하는 중',
      detail: '이번엔 친구 이야기를 들어봐요.',
      tone: 'speaking',
      micActive: false,
      pulse: false,
    };
  }

  if (isSendingVoice || isAwaitingAiResponse) {
    return {
      label: '생각하는 중',
      detail: '조금만 기다리면 대답할게요.',
      tone: 'waiting',
      micActive: false,
      pulse: false,
    };
  }

  if (!isVoiceMonitoringEnabled) {
    return {
      label: '마이크 쉬는 중',
      detail: '마이크를 누르면 다시 들을게요.',
      tone: 'muted',
      micActive: false,
      pulse: false,
    };
  }

  if (isSpeechActive) {
    return {
      label: '듣는 중',
      detail:
        previewConnectionStatus === 'unavailable'
          ? '실시간 자막은 잠시 쉬고 있어요.'
          : '하고 싶은 말을 편하게 해봐요.',
      tone: 'listening',
      micActive: true,
      pulse: true,
    };
  }

  if (isMonitoring) {
    return {
      label: '마이크 켜짐',
      detail: '말을 시작하면 들을게요.',
      tone: 'muted',
      micActive: true,
      pulse: false,
    };
  }

  return {
    label: '준비 중',
    detail: '잠시 후 다시 들을게요.',
    tone: 'muted',
    micActive: false,
    pulse: false,
  };
}

function ConversationStatusPill({
  info,
  notice,
}: {
  info: ConversationStatusInfo;
  notice: string | null;
}) {
  return (
    <View style={[styles.statusPill, styles[`${info.tone}StatusPill`]]}>
      <View style={styles.statusPillIconWrap}>
        <View style={[styles.statusPillDot, styles[`${info.tone}StatusDot`]]} />
      </View>
      <View style={styles.statusPillTextWrap}>
        <Text
          ellipsizeMode="tail"
          numberOfLines={1}
          style={styles.statusPillLabel}
        >
          {notice ?? info.label}
        </Text>
        {notice ? (
          <Text
            ellipsizeMode="tail"
            numberOfLines={1}
            style={styles.statusPillDetail}
          >
            {info.label}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  raisedConversationSurface: {
    transform: [{ translateY: -CONVERSATION_SURFACE_RAISE_OFFSET }],
  },
  characterFieldOverlay: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  previewBubble: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D9E7FF',
    borderRadius: 18,
    borderWidth: 2,
    elevation: 3,
    left: 28,
    maxWidth: '72%',
    paddingHorizontal: 16,
    paddingVertical: 12,
    position: 'absolute',
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    top: '42%',
    zIndex: 12,
  },
  previewBubbleTail: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 2,
    borderColor: '#D9E7FF',
    borderLeftWidth: 2,
    height: 14,
    left: -8,
    position: 'absolute',
    top: 18,
    transform: [{ rotate: '45deg' }],
    width: 14,
  },
  previewBubbleText: {
    color: '#24324B',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
  },
  statusPill: {
    alignItems: 'center',
    alignSelf: 'center',
    borderRadius: 22,
    borderWidth: 2,
    elevation: 3,
    flexDirection: 'row',
    marginTop: 4,
    maxWidth: '92%',
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 5,
    shadowColor: '#000000',
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  readyStatusPill: {
    backgroundColor: '#FFFDF3',
    borderColor: '#FEDA33',
  },
  listeningStatusPill: {
    backgroundColor: '#EFFBFF',
    borderColor: '#66D4FF',
  },
  waitingStatusPill: {
    backgroundColor: '#FFF8E2',
    borderColor: '#FCBB04',
  },
  speakingStatusPill: {
    backgroundColor: '#F4FFE8',
    borderColor: '#A9E241',
  },
  mutedStatusPill: {
    backgroundColor: '#F6F6F6',
    borderColor: '#D7D7D7',
  },
  errorStatusPill: {
    backgroundColor: '#FFF0F0',
    borderColor: '#FF8A8A',
  },
  statusPillIconWrap: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.72)',
    borderRadius: 11,
    height: 20,
    justifyContent: 'center',
    marginRight: 6,
    width: 20,
  },
  statusPillDot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  readyStatusDot: {
    backgroundColor: '#FEDA33',
  },
  listeningStatusDot: {
    backgroundColor: '#00BFFF',
  },
  waitingStatusDot: {
    backgroundColor: '#FCBB04',
  },
  speakingStatusDot: {
    backgroundColor: '#81DD30',
  },
  mutedStatusDot: {
    backgroundColor: '#BDBDBD',
  },
  errorStatusDot: {
    backgroundColor: '#FF5A5A',
  },
  statusPillTextWrap: {
    flexShrink: 1,
  },
  statusPillLabel: {
    color: '#24324B',
    fontSize: 12,
    fontWeight: '800',
    lineHeight: 15,
  },
  statusPillDetail: {
    color: 'rgba(36, 50, 75, 0.62)',
    fontSize: 9,
    fontWeight: '700',
    lineHeight: 11,
  },
  micPulseRing: {
    borderColor: 'rgba(102, 212, 255, 0.52)',
    borderRadius: 58,
    borderWidth: 4,
    height: 116,
    position: 'absolute',
    width: 116,
  },
  micWaitBadge: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#FCBB04',
    borderRadius: 15,
    borderWidth: 2,
    height: 30,
    justifyContent: 'center',
    position: 'absolute',
    right: 2,
    top: 2,
    width: 30,
    zIndex: 3,
  },
  micWaitBadgeText: {
    color: '#FC9B04',
    fontSize: 16,
    fontWeight: '900',
    lineHeight: 18,
  },
  conversationSettingsPopover: {
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderColor: 'rgba(255, 255, 255, 0.8)',
    borderRadius: 18,
    borderWidth: 1,
    elevation: 8,
    paddingHorizontal: 16,
    paddingVertical: 14,
    position: 'absolute',
    right: 18,
    shadowColor: '#000000',
    shadowOffset: { height: 4, width: 0 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    top: 72,
    width: 228,
    zIndex: 35,
  },
  endingIrisOverlay: {
    borderColor: '#000000',
    position: 'absolute',
  },
  endingBubbleTailBorder: {
    borderLeftColor: 'transparent',
    borderLeftWidth: 8,
    borderRightColor: 'transparent',
    borderRightWidth: 8,
    borderTopColor: 'rgba(255,255,255,0.7)',
    borderTopWidth: 10,
    bottom: -10,
    height: 0,
    left: '50%',
    marginLeft: -8,
    position: 'absolute',
    width: 0,
  },
  endingBubbleTailFill: {
    borderLeftColor: 'transparent',
    borderLeftWidth: 7,
    borderRightColor: 'transparent',
    borderRightWidth: 7,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderTopWidth: 9,
    bottom: -8,
    height: 0,
    left: '50%',
    marginLeft: -7,
    position: 'absolute',
    width: 0,
  },
  endingMascotBubbleTailBorder: {
    borderBottomColor: 'transparent',
    borderBottomWidth: 8,
    borderLeftColor: 'rgba(255,255,255,0.7)',
    borderLeftWidth: 10,
    borderTopColor: 'transparent',
    borderTopWidth: 8,
    height: 0,
    position: 'absolute',
    right: -10,
    top: '50%',
    width: 0,
  },
  endingMascotBubbleTailFill: {
    borderBottomColor: 'transparent',
    borderBottomWidth: 7,
    borderLeftColor: 'rgba(255,255,255,0.95)',
    borderLeftWidth: 9,
    borderTopColor: 'transparent',
    borderTopWidth: 7,
    height: 0,
    position: 'absolute',
    right: -8,
    top: '50%',
    width: 0,
  },
  endingMascotBubble: {
    maxWidth: ENDING_MASCOT_BUBBLE_WIDTH,
  },
  endingMascotImage: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  endingMascotContainer: {},
});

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
            <Text className="p-3 font-cafe text-2xl text-black">대화 기록</Text>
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
              <HistoryStateText text="아직 나눈 이야기가 없어요." />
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

function ConversationAudioSettingsPopover({
  characterVoiceVolume,
  onChangeCharacterVoiceVolume,
}: {
  characterVoiceVolume: number;
  onChangeCharacterVoiceVolume: (volume: number) => void;
}) {
  return (
    <View style={styles.conversationSettingsPopover}>
      {/*
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="font-bold text-base text-black">배경음악</Text>
        <SettingToggle
          value={backgroundMusicEnabled}
          onValueChange={onChangeBackgroundMusicEnabled}
        />
      </View>

      <CompactVolumeControl
        disabled={!backgroundMusicEnabled}
        label="배경음악"
        onChange={onChangeBackgroundMusicVolume}
        value={backgroundMusicVolume}
      />
      */}
      <View className="mt-4">
        <CompactVolumeControl
          label="캐릭터 음량"
          onChange={onChangeCharacterVoiceVolume}
          value={characterVoiceVolume}
        />
      </View>
    </View>
  );
}

function CompactVolumeControl({
  disabled = false,
  label,
  onChange,
  value,
}: {
  disabled?: boolean;
  label: string;
  onChange: (value: number) => void;
  value: number;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const percentage = Math.round(value * 100);

  function handleTrackLayout(event: LayoutChangeEvent) {
    setTrackWidth(event.nativeEvent.layout.width);
  }

  function updateValueFromGesture(event: GestureResponderEvent) {
    if (disabled || !trackWidth) {
      return;
    }

    onChange(clampNumber(event.nativeEvent.locationX / trackWidth, 0, 1));
  }

  return (
    <View className={disabled ? 'opacity-45' : 'opacity-100'}>
      <View className="mb-2 flex-row items-center justify-between">
        <Text className="font-bold text-sm text-black/70">{label}</Text>
        <Text className="font-bold text-xs text-black/40">{percentage}%</Text>
      </View>
      <View
        className="h-8 justify-center"
        onLayout={handleTrackLayout}
        onMoveShouldSetResponder={() => !disabled}
        onResponderGrant={updateValueFromGesture}
        onResponderMove={updateValueFromGesture}
        onStartShouldSetResponder={() => !disabled}
      >
        <View className="h-2 overflow-hidden rounded-full bg-black/10">
          <View
            className="h-full rounded-full bg-primary"
            style={{ width: `${percentage}%` }}
          />
        </View>
        <View
          className="absolute h-5 w-5 rounded-full border-2 border-white bg-primary shadow-sm"
          pointerEvents="none"
          style={{
            left: `${percentage}%`,
            marginLeft: -10,
          }}
        />
      </View>
    </View>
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

async function runSmartThingsCommands(
  commands: SmartThingsConversationCommand[],
  timing: SmartThingsCommandTiming,
  accessToken?: string | null,
) {
  const targetCommands = commands.filter((command) => command.timing === timing);

  for (const command of targetCommands) {
    try {
      await executeSmartThingsCommand({
        accessToken,
        request: command,
      });
    } catch (error) {
      console.warn('SmartThings command failed:', error);
    }
  }
}

function runSmartThingsSwitchCommand(
  on: boolean,
  accessToken?: string | null,
) {
  return executeSmartThingsCommand({
    accessToken,
    request: {
      timing: on ? 'BEFORE_SPEECH' : 'AFTER_SPEECH',
      command: {
        action: 'SWITCH',
        parameters: { on },
      },
    },
  });
}

export default ConversationScreen;

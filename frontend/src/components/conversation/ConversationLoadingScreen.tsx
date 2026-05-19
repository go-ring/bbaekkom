import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { startConversation } from '../../api/conversation/startConversation';
import { subscribeConversation } from '../../api/conversation/subscribeConversation';
import {
  clearPreparedConversationConnections,
  setPreparedConversationConnections,
} from '../../api/conversation/preparedConversationConnections';
import {
  openConversationPreviewWebSocket,
  type PreviewConnectionStatus,
} from '../../api/conversation/previewWebSocket';
import { useVADRecorder } from '../../hooks/useVADRecorder';
import { useAuthStore } from '../../store/useAuthStore';
import { useConversationStore } from '../../store/useConversationStore';
import type { CharacterDetail, CharacterSummary } from '../../types/character';
import type { ConversationSubscription } from '../../types/conversation';
import CompositedCharacterArtwork from '../character/CompositedCharacterArtwork';

type ConversationLoadingScreenProps = {
  character?: CharacterDetail | CharacterSummary | null;
  onCancel?: () => void;
  onReady?: () => void;
  profileId?: number;
  requestedTimerMinutes?: number;
  sleepTime?: string | null;
};

type ConversationStoreSnapshot = ReturnType<
  typeof useConversationStore.getState
>;
type AudioReadinessRecorder = Pick<
  ReturnType<typeof useVADRecorder>,
  'startMonitoring' | 'stopMonitoring'
>;
type StartConversationResult = Awaited<ReturnType<typeof startConversation>>;

const inFlightStartConversationByKey = new Map<
  string,
  Promise<StartConversationResult>
>();

const CHARACTER_SIZE = 244;
const CONVERSATION_LOADING_MIN_MS = 3000;
const CONVERSATION_SSE_READY_TIMEOUT_MS = 8000;
const CONVERSATION_PREVIEW_WS_READY_TIMEOUT_MS = 8000;
const CONVERSATION_AUDIO_READY_SAMPLE_MS = 900;
const WAKE_UP_ANIMATION_MS = 2200;
const CONVERSATION_PREPARATION_ERROR_MESSAGE = '앗! 다시 깨워보아요...';
const CAFE_FONT_FAMILY = Platform.select({
  ios: 'Cafe24 Ssurround OTF Bold',
  android: 'Cafe24Ssurround',
  default: 'Cafe24Ssurround',
});
const SURPRISING_IMAGE = require('../../assets/images/conversation/surprising.webp');
const ZZZ_ITEMS = [
  { delay: 0, size: 18, x: 80 },
  { delay: 380, size: 24, x: 122 },
  { delay: 760, size: 30, x: 166 },
] as const;

function ConversationLoadingScreen({
  character,
  onCancel,
  onReady,
  profileId,
  requestedTimerMinutes,
  sleepTime = null,
}: ConversationLoadingScreenProps) {
  const accessToken = useAuthStore((state) => state.accessToken);
  const { startMonitoring, stopMonitoring } = useVADRecorder();
  const resetConversation = useConversationStore(
    (state) => state.resetConversation,
  );
  const setConversation = useConversationStore(
    (state) => state.setConversation,
  );
  const setConversationCharacter = useConversationStore(
    (state) => state.setConversationCharacter,
  );
  const conversationCharacter = useConversationStore(
    (state) => state.character,
  );
  const setConnectionStatus = useConversationStore(
    (state) => state.setConnectionStatus,
  );
  const setConversationErrorMessage = useConversationStore(
    (state) => state.setErrorMessage,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [, setStatusMessage] = useState('잠시만 기다려 주세요');
  const [retryKey, setRetryKey] = useState(0);
  const [isWakingUp, setIsWakingUp] = useState(false);
  const [faceAssemblyKey, setFaceAssemblyKey] = useState(0);
  const activeAttemptRef = useRef(0);
  const activePreparationKeyRef = useRef<string | null>(null);
  const hasPreparedConnectionsRef = useRef(false);
  const onReadyRef = useRef(onReady);
  const onCancelRef = useRef(onCancel);
  const breatheProgress = useSharedValue(0);
  const sleepTilt = useSharedValue(0);
  const zzzProgress = useSharedValue(0);
  const wakeProgress = useSharedValue(0);
  const skyProgress = useSharedValue(0);
  const burstProgress = useSharedValue(0);
  const characterId = character?.characterId;
  const canPrepare =
    characterId != null &&
    typeof profileId === 'number' &&
    typeof requestedTimerMinutes === 'number' &&
    typeof onReady === 'function';
  const conversationCharacterMatchesRequest =
    conversationCharacter?.characterId === character?.characterId;
  const displayCharacter = conversationCharacterMatchesRequest
    ? conversationCharacter
    : character;

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    breatheProgress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1300, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    sleepTilt.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1700, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      true,
    );
    zzzProgress.value = withRepeat(
      withTiming(1, { duration: 2100, easing: Easing.out(Easing.cubic) }),
      -1,
      false,
    );

    return () => {
      cancelAnimation(breatheProgress);
      cancelAnimation(sleepTilt);
      cancelAnimation(zzzProgress);
      cancelAnimation(wakeProgress);
      cancelAnimation(skyProgress);
      cancelAnimation(burstProgress);
    };
  }, [
    breatheProgress,
    burstProgress,
    skyProgress,
    sleepTilt,
    wakeProgress,
    zzzProgress,
  ]);

  useEffect(() => {
    if (
      !canPrepare ||
      characterId == null ||
      profileId == null ||
      requestedTimerMinutes == null
    ) {
      return;
    }

    const preparationKey = [
      profileId,
      characterId,
      requestedTimerMinutes,
      sleepTime ?? 'none',
      retryKey,
    ].join(':');

    if (activePreparationKeyRef.current === preparationKey) {
      return;
    }

    let isCancelled = false;
    activePreparationKeyRef.current = preparationKey;
    hasPreparedConnectionsRef.current = false;
    const attemptId = activeAttemptRef.current + 1;
    activeAttemptRef.current = attemptId;

    const prepareConversation = async () => {
      const startedAt = Date.now();

      try {
        setErrorMessage(null);
        setConversationErrorMessage(null);
        setConversationCharacter(null);
        setStatusMessage('마이크를 준비하고 있어요.');

        const microphoneReady = await ensureMicrophonePermission();

        if (isCancelled || activeAttemptRef.current !== attemptId) {
          return;
        }

        if (!microphoneReady) {
          const permissionMessage = '대화를 시작하려면 마이크 권한이 필요해요.';
          console.warn('[ConversationLoading] microphone permission denied before session creation');
          setConversationErrorMessage(permissionMessage);
          setErrorMessage(permissionMessage);
          Alert.alert('마이크 권한이 필요해요', permissionMessage, [
            {
              text: '확인',
              onPress: () => onCancelRef.current?.(),
            },
          ]);
          return;
        }
        setStatusMessage('대화방을 준비하고 있어요');

        const conversation = await startConversationOnce(preparationKey, () =>
          startConversation(
            profileId,
            {
              characterId,
              requestedTimerMinutes,
            },
            accessToken ?? undefined,
          ),
        );

        if (isCancelled || activeAttemptRef.current !== attemptId) {
          return;
        }

        setConversation(
          profileId,
          conversation.chatSessionId,
          conversation.character,
          requestedTimerMinutes,
          sleepTime,
          Date.now(),
          conversation.smartThings,
        );
        if (conversation.character) {
          setConversationCharacter(conversation.character);
        }
        setStatusMessage('친구와 연결하고 있어요');

        const readinessResults = await Promise.allSettled([
          withReadinessLogging(
            'sse',
            waitForConversationSseReady({
              accessToken,
              chatSessionId: conversation.chatSessionId,
              profileId,
              setConnectionStatus,
              setConversationCharacter,
            }),
          ),
          withReadinessLogging(
            'preview',
            waitForConversationPreviewReady({
              accessToken,
              chatSessionId: conversation.chatSessionId,
              profileId,
            }),
          ),
          withReadinessLogging(
            'audio',
            sampleAudioReadiness(
              { startMonitoring, stopMonitoring },
              setStatusMessage,
            ),
          ),
        ]);
        const readinessError = readinessResults.find(
          (result) => result.status === 'rejected',
        );

        if (readinessError) {
          readinessResults.forEach((result) => {
            if (result.status !== 'fulfilled' || !result.value) {
              return;
            }

            if ('sendSpeechStart' in result.value) {
              result.value.close();
              return;
            }

            if ('close' in result.value) {
              result.value.close();
            }
          });
          throw readinessError.reason;
        }
        const sseResult = readinessResults[0];
        const previewResult = readinessResults[1];

        if (
          sseResult.status !== 'fulfilled' ||
          previewResult.status !== 'fulfilled'
        ) {
          throw new Error('대화 준비 중 문제가 발생했어요.');
        }

        const sseSubscription = sseResult.value;
        const previewClient = previewResult.value;

        if (isCancelled || activeAttemptRef.current !== attemptId) {
          return;
        }

        setPreparedConversationConnections({
          chatSessionId: conversation.chatSessionId,
          profileId,
          previewClient,
          sseSubscription,
        });
        hasPreparedConnectionsRef.current = true;

        await waitForMinimumLoading(startedAt);

        if (!isCancelled && activeAttemptRef.current === attemptId) {
          setStatusMessage('친구가 깨어났어요!');
          setIsWakingUp(true);
          setFaceAssemblyKey((previous) => previous + 1);
          wakeProgress.value = withSequence(
            withTiming(1, {
              duration: 180,
              easing: Easing.out(Easing.back(2.8)),
            }),
            withTiming(0.82, {
              duration: 120,
              easing: Easing.inOut(Easing.quad),
            }),
            withTiming(1, {
              duration: 180,
              easing: Easing.out(Easing.back(1.8)),
            }),
          );
          burstProgress.value = withSequence(
            withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }),
            withTiming(0, { duration: 420, easing: Easing.in(Easing.cubic) }),
          );
          skyProgress.value = withDelay(
            1050,
            withTiming(1, { duration: 900, easing: Easing.in(Easing.cubic) }),
          );
          await wait(WAKE_UP_ANIMATION_MS);
        }

        if (!isCancelled && activeAttemptRef.current === attemptId) {
          onReadyRef.current?.();
        }
      } catch {
        if (isCancelled || activeAttemptRef.current !== attemptId) {
          return;
        }

        const nextErrorMessage = getPreparationErrorMessage();

        resetConversation();
        clearPreparedConversationConnections({ profileId });
        setConnectionStatus('error');
        setConversationErrorMessage(nextErrorMessage);
        setErrorMessage(nextErrorMessage);
      } finally {
        if (activeAttemptRef.current === attemptId) {
          activePreparationKeyRef.current = null;
        }
      }
    };

    prepareConversation();

    return () => {
      isCancelled = true;
      if (!hasPreparedConnectionsRef.current) {
        activePreparationKeyRef.current = null;
      }
      if (!hasPreparedConnectionsRef.current) {
        clearPreparedConversationConnections({ profileId });
      }
      stopMonitoring({ commitPendingSpeech: false }).catch(() => undefined);
    };
  }, [
    accessToken,
    canPrepare,
    characterId,
    profileId,
    requestedTimerMinutes,
    resetConversation,
    retryKey,
    setConnectionStatus,
    setConversation,
    setConversationCharacter,
    setConversationErrorMessage,
    sleepTime,
    burstProgress,
    skyProgress,
    startMonitoring,
    stopMonitoring,
    wakeProgress,
  ]);

  const sleepingCharacterStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - skyProgress.value * 1.2),
    transform: [
      { translateY: breatheProgress.value * 8 - skyProgress.value * 620 },
      {
        rotate: `${isWakingUp ? -10 + wakeProgress.value * 20 : -5 + sleepTilt.value * 3}deg`,
      },
      { scaleX: 1 + breatheProgress.value * 0.025 + wakeProgress.value * 0.1 },
      { scaleY: 1 - breatheProgress.value * 0.025 + wakeProgress.value * 0.18 },
    ],
  }));

  const surprisePopStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, burstProgress.value * (1 - skyProgress.value * 2.5)),
    transform: [
      { translateY: -52 - burstProgress.value * 18 },
      { scale: 0.35 + burstProgress.value * 1.05 },
      { rotate: `${-14 + burstProgress.value * 18}deg` },
    ],
  }));

  const surprisingImageStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, burstProgress.value * (1 - skyProgress.value * 2.5)),
    transform: [
      { translateY: -8 - burstProgress.value * 8 },
      { scale: 0.75 + burstProgress.value * 0.28 },
      { rotate: `${-8 + Math.sin(burstProgress.value * Math.PI * 6) * 5}deg` },
    ],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - skyProgress.value * 1.7),
    transform: [{ translateY: skyProgress.value * 34 }],
  }));

  return (
    <View style={styles.screen}>
      <View style={styles.glow} />
      <View style={styles.sleepStage}>
        {isWakingUp ? (
          <Animated.View style={[styles.surprisePop, surprisePopStyle]}>
            <Text style={styles.surpriseMark}>!</Text>
            <View style={styles.surpriseTail} />
          </Animated.View>
        ) : null}
        {isWakingUp ? (
          <Animated.Image
            resizeMode="contain"
            source={SURPRISING_IMAGE}
            style={[styles.surprisingImage, surprisingImageStyle]}
          />
        ) : null}
        <Animated.View style={[styles.characterWrap, sleepingCharacterStyle]}>
          <CompositedCharacterArtwork
            key={
              displayCharacter?.characterId ?? 'conversation-loading-character'
            }
            baseImageUrl={
              (character as CharacterDetail | null | undefined)?.baseImageUrl ??
              (displayCharacter as CharacterDetail | null | undefined)
                ?.baseImageUrl ??
              (displayCharacter as CharacterDetail | null | undefined)
                ?.baseImage?.imageUrl ??
              displayCharacter?.characterImageUrl ??
              displayCharacter?.thumbnailImageUrl
            }
            emotion={
              (displayCharacter as CharacterDetail | null | undefined)
                ?.defaultEmotion
            }
            faceAssets={
              (displayCharacter as CharacterDetail | null | undefined)
                ?.faceAssets
            }
            facePosition={
              (displayCharacter as CharacterDetail | null | undefined)
                ?.facePosition
            }
            animateFaceAssembly={isWakingUp}
            faceAssemblyTriggerKey={faceAssemblyKey}
            hideFaceUntilAssembly
            size={CHARACTER_SIZE}
          />
          <View style={styles.sleepShadow} />
        </Animated.View>

        {!isWakingUp
          ? ZZZ_ITEMS.map((item, index) => (
              <ZzzBubble
                delay={item.delay}
                key={item.delay}
                progress={zzzProgress}
                size={item.size}
                x={item.x}
                y={index * -8}
              />
            ))
          : null}
      </View>

      <Animated.View style={titleStyle}>
        <Text style={styles.title}>
          {isWakingUp ? '번쩍! 친구가 일어났어요' : '친구를 깨우는 중...'}
        </Text>
        {errorMessage ? (
          <Text style={[styles.subtitle, styles.errorText]}>
            {errorMessage}
          </Text>
        ) : null}
      </Animated.View>
      {errorMessage ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setRetryKey((previous) => previous + 1)}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryButtonText}>다시 시도</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>돌아가기</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function ZzzBubble({
  delay,
  progress,
  size,
  x,
  y,
}: {
  delay: number;
  progress: SharedValue<number>;
  size: number;
  x: number;
  y: number;
}) {
  const zzzStyle = useAnimatedStyle(() => {
    const delayedProgress =
      ((progress.value * 2100 - delay + 2100) % 2100) / 2100;

    return {
      opacity:
        delayedProgress < 0.12
          ? delayedProgress / 0.12
          : Math.max(0, 1 - delayedProgress * 1.1),
      transform: [
        { translateX: x + delayedProgress * 34 },
        { translateY: y - delayedProgress * 104 },
        { scale: 0.65 + delayedProgress * 0.65 },
        { rotate: `${-8 + delayedProgress * 12}deg` },
      ],
    };
  });

  return (
    <Animated.Text style={[styles.zzz, { fontSize: size }, zzzStyle]}>
      Z
    </Animated.Text>
  );
}

async function ensureMicrophonePermission() {
  if (Platform.OS !== 'android') {
    return true;
  }

  const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
  const alreadyGranted = await PermissionsAndroid.check(permission);
  if (alreadyGranted) {
    return true;
  }

  const result = await PermissionsAndroid.request(permission, {
    title: '마이크 권한이 필요해요',
    message: '캐릭터와 대화하려면 마이크 권한이 필요해요.',
    buttonPositive: '허용',
    buttonNegative: '취소',
  });

  return result === PermissionsAndroid.RESULTS.GRANTED;
}

async function withReadinessLogging<T>(label: string, task: Promise<T>) {
  try {
    const result = await task;
    console.info(`[ConversationLoading] ${label} readiness ready`);
    return result;
  } catch (error) {
    console.warn(
      `[ConversationLoading] ${label} readiness failed`,
      error instanceof Error ? error.message : error,
    );
    throw error;
  }
}

function waitForConversationSseReady({
  accessToken,
  chatSessionId,
  profileId,
  setConnectionStatus,
  setConversationCharacter,
}: {
  accessToken: string | null;
  chatSessionId: string;
  profileId: number;
  setConnectionStatus: ConversationStoreSnapshot['setConnectionStatus'];
  setConversationCharacter: ConversationStoreSnapshot['setConversationCharacter'];
}) {
  return new Promise<ConversationSubscription>((resolve, reject) => {
    let subscription: ConversationSubscription | null = null;
    let didSettle = false;
    const timeoutId = setTimeout(() => {
      didSettle = true;
      subscription?.close();
      setConnectionStatus('error');
      reject(new Error('대화 연결 준비 시간이 초과되었어요.'));
    }, CONVERSATION_SSE_READY_TIMEOUT_MS);

    setConnectionStatus('connecting');
    subscription = subscribeConversation({
      accessToken,
      chatSessionId,
      profileId,
      onConversation: () => undefined,
      onEnd: () => undefined,
      onError: (error) => {
        if (didSettle) {
          return;
        }

        didSettle = true;
        clearTimeout(timeoutId);
        subscription?.close();
        setConnectionStatus('error');
        reject(error);
      },
      onInit: (initEvent) => {
        if (didSettle) {
          return;
        }

        didSettle = true;
        clearTimeout(timeoutId);

        if (initEvent.character) {
          setConversationCharacter(initEvent.character);
        }

        setConnectionStatus('connected');
        if (subscription) {
          resolve(subscription);
        }
      },
    });
  });
}

function waitForConversationPreviewReady({
  accessToken,
  chatSessionId,
  profileId,
}: {
  accessToken: string | null;
  chatSessionId: string;
  profileId: number;
}) {
  return new Promise<ReturnType<typeof openConversationPreviewWebSocket>>(
    (resolve, reject) => {
      let didSettle = false;
      let previewClient: ReturnType<typeof openConversationPreviewWebSocket> | null = null;
      const timeoutId = setTimeout(() => {
        didSettle = true;
        previewClient?.close();
        reject(new Error('실시간 미리보기 연결 준비 시간이 초과되었어요.'));
      }, CONVERSATION_PREVIEW_WS_READY_TIMEOUT_MS);

      const settleConnected = () => {
        if (didSettle || !previewClient) {
          return;
        }

        didSettle = true;
        clearTimeout(timeoutId);
        resolve(previewClient);
      };

      previewClient = openConversationPreviewWebSocket({
        accessToken,
        chatSessionId,
        profileId,
        onError: (message) => {
          if (didSettle) {
            return;
          }

          didSettle = true;
          clearTimeout(timeoutId);
          previewClient?.close();
          reject(new Error(message));
        },
        onStatusChange: (status: PreviewConnectionStatus) => {
          if (status === 'connected') {
            settleConnected();
          }
        },
      });
    },
  );
}

async function sampleAudioReadiness(
  recorder: AudioReadinessRecorder,
  setStatusMessage: (message: string) => void,
) {
  setStatusMessage('마이크와 주변 소리를 확인하고 있어요');
  await recorder.startMonitoring();

  try {
    await wait(CONVERSATION_AUDIO_READY_SAMPLE_MS);
  } finally {
    await recorder.stopMonitoring({ commitPendingSpeech: false });
  }
}

function waitForMinimumLoading(startedAt: number) {
  const elapsedMs = Date.now() - startedAt;
  const remainingMs = Math.max(0, CONVERSATION_LOADING_MIN_MS - elapsedMs);

  return wait(remainingMs);
}

function startConversationOnce(
  key: string,
  factory: () => Promise<StartConversationResult>,
) {
  const inFlightConversation = inFlightStartConversationByKey.get(key);

  if (inFlightConversation) {
    return inFlightConversation;
  }

  const nextConversation = factory().finally(() => {
    inFlightStartConversationByKey.delete(key);
  });

  inFlightStartConversationByKey.set(key, nextConversation);
  return nextConversation;
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function getPreparationErrorMessage() {
  return CONVERSATION_PREPARATION_ERROR_MESSAGE;
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
  },
  characterWrap: {
    alignItems: 'center',
    height: CHARACTER_SIZE,
    justifyContent: 'center',
    overflow: 'visible',
    width: CHARACTER_SIZE,
  },
  errorText: {
    color: '#FCA5A5',
    textAlign: 'center',
  },
  glow: {
    backgroundColor: 'rgba(255, 216, 77, 0.18)',
    borderRadius: 180,
    height: 360,
    position: 'absolute',
    top: '24%',
    width: 360,
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#FFD84D',
    borderRadius: 999,
    minWidth: 118,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: '#1F2937',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 15,
  },
  screen: {
    alignItems: 'center',
    backgroundColor: '#101D33',
    flex: 1,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 28,
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 999,
    minWidth: 104,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  secondaryButtonText: {
    color: '#FFFFFF',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 15,
  },
  sleepShadow: {
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    borderRadius: 999,
    bottom: -18,
    height: 22,
    position: 'absolute',
    width: 150,
  },
  sleepStage: {
    alignItems: 'center',
    height: 330,
    justifyContent: 'center',
    marginBottom: 28,
    overflow: 'visible',
    width: 330,
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.72)',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 16,
    marginTop: 9,
  },
  title: {
    color: '#ffffff',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 28,
  },
  surpriseMark: {
    color: '#111827',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 46,
    lineHeight: 50,
  },
  surprisePop: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#111827',
    borderRadius: 18,
    borderWidth: 3,
    elevation: 8,
    height: 70,
    justifyContent: 'center',
    position: 'absolute',
    right: 52,
    top: 30,
    width: 82,
    zIndex: 3,
  },
  surpriseTail: {
    backgroundColor: '#FFFFFF',
    borderBottomColor: '#111827',
    borderBottomWidth: 3,
    borderRightColor: '#111827',
    borderRightWidth: 3,
    bottom: -12,
    height: 24,
    position: 'absolute',
    right: 16,
    transform: [{ rotate: '45deg' }],
    width: 24,
  },
  surprisingImage: {
    height: 116,
    left: 18,
    position: 'absolute',
    top: 34,
    width: 116,
    zIndex: 2,
  },
  zzz: {
    color: '#FFFFFF',
    fontFamily: CAFE_FONT_FAMILY,
    left: 150,
    position: 'absolute',
    textShadowColor: 'rgba(125, 211, 252, 0.8)',
    textShadowOffset: { height: 0, width: 0 },
    textShadowRadius: 7,
    top: 86,
  },
});

export default ConversationLoadingScreen;

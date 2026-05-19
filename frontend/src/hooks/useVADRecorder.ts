import { useCallback, useEffect, useRef, useState } from 'react';
import {
  NativeEventEmitter,
  NativeModules,
  Platform,
  type EmitterSubscription,
} from 'react-native';

type TimeoutHandle = ReturnType<typeof setTimeout>;

type StopMonitoringOptions = {
  commitPendingSpeech?: boolean;
};

type CaptureMetrics = {
  configuredSampleRate: number;
  effectiveInputSampleRate: number;
  estimatedInputSampleRate: number;
  rawSampleCount: number;
  vadSampleCount: number;
  uploadSampleRate: number;
  uploadSampleCount: number;
  expectedSampleCount: number;
  configuredSampleRateRatio: number;
  wallDurationMs: number;
  captureDurationMs: number;
  uploadDurationMs: number;
  callbackFps: number;
  frameCount: number;
  frameLength: number;
  discardedStartupFrameCount: number;
  finalizationReason: string;
};

type DebugFiles = {
  rawInput?: string;
  vadSelected?: string;
  upload?: string;
  trace?: string;
};

export type PreviewAudioChunk = {
  sequence: number;
  durationMs: number;
  sampleRate: 16000;
  sampleCount: number;
  encoding: 'PCM16LE';
  pcmBase64: string;
};

type VADRecorderState = {
  isMonitoring: boolean;
  isRecording: boolean;
  isSpeechActive: boolean;
  lastDb: number | null;
  frameCount: number;
  speechSampleCount: number;
  lastUtteranceSampleCount: number;
  lastUtteranceDurationMs: number;
  lastUtteranceFilePath: string | null;
  lastCaptureMetrics: CaptureMetrics | null;
  lastDebugFiles: DebugFiles | null;
  previewSpeechStartCount: number;
  previewSpeechEndCount: number;
  lastPreviewAudioChunk: PreviewAudioChunk | null;
  previewAudioChunkQueueVersion: number;
  utteranceCount: number;
  error: string | null;
  getLastUtteranceSamples: () => number[];
  getLastUtteranceWavBytes: () => Uint8Array;
  getLastUtteranceFilePath: () => string | null;
  drainPreviewAudioChunks: () => PreviewAudioChunk[];
  discardPendingSpeech: () => void;
  startMonitoring: () => Promise<void>;
  stopMonitoring: (options?: StopMonitoringOptions) => Promise<void>;
};

type NativeVadRecorderModule = {
  hasRecordAudioPermission: () => Promise<boolean>;
  start: (options: Record<string, unknown>) => Promise<void>;
  stop: (options: StopMonitoringOptions) => Promise<void>;
  discardPendingSpeech: () => Promise<void>;
  getLastUtteranceFilePath: () => Promise<string | null>;
};

type NativeLevelEvent = {
  db?: number;
  speechActive?: boolean;
  frameCount?: number;
};

type NativeStateEvent = {
  state?: 'recording' | 'speech' | 'stopped';
  db?: number;
};

type NativeSpeechFinalizedEvent = {
  filePath?: string;
  durationMs?: number;
  sampleCount?: number;
  metrics?: CaptureMetrics;
  debugFiles?: DebugFiles;
};

type NativeAudioChunkEvent = PreviewAudioChunk;

const NativeVadRecorder = NativeModules.NativeVadRecorder as
  | NativeVadRecorderModule
  | undefined;

const nativeRecorderEmitter = NativeVadRecorder
  ? new NativeEventEmitter(NativeModules.NativeVadRecorder)
  : null;

const OUTPUT_SAMPLE_RATE = 16000;
const FRAME_LENGTH = 1024;
const VOICE_THRESHOLD_DB = -40;
const NOISE_FLOOR_MARGIN_DB = 10;
const PRE_ROLL_DURATION_MS = 500;
const SILENCE_DURATION_MS = 2500;
const SILENCE_KEEP_DURATION_MS = 450;
const MAX_UTTERANCE_DURATION_MS = 15000;
const STARTUP_DISCARD_DURATION_MS = 200;
const LEVEL_EVENT_INTERVAL_MS = 250;
const TTS_ROUTE_SETTLE_DELAY_MS = 200;

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();

    if (message.includes('permission')) {
      return '마이크 권한이 필요해요. 설정에서 마이크 권한을 허용해 주세요.';
    }

    if (
      message.includes('record') ||
      message.includes('microphone') ||
      message.includes('audio')
    ) {
      return '마이크를 사용할 수 없어요. 잠시 후 다시 시도해 주세요.';
    }
  }

  return '음성 녹음 중 문제가 발생했어요. 다시 시도해 주세요.';
}

function hasNativeRecorder(): NativeVadRecorderModule {
  if (!NativeVadRecorder || Platform.OS !== 'android') {
    throw new Error('Native audio recorder is not available on this platform.');
  }

  return NativeVadRecorder;
}

export function useVADRecorder(): VADRecorderState {
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isSpeechActive, setIsSpeechActive] = useState(false);
  const [lastDb, setLastDb] = useState<number | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [speechSampleCount, setSpeechSampleCount] = useState(0);
  const [lastUtteranceSampleCount, setLastUtteranceSampleCount] = useState(0);
  const [lastUtteranceDurationMs, setLastUtteranceDurationMs] = useState(0);
  const [lastUtteranceFilePath, setLastUtteranceFilePath] = useState<
    string | null
  >(null);
  const [lastCaptureMetrics, setLastCaptureMetrics] =
    useState<CaptureMetrics | null>(null);
  const [lastDebugFiles, setLastDebugFiles] = useState<DebugFiles | null>(null);
  const [previewSpeechStartCount, setPreviewSpeechStartCount] = useState(0);
  const [previewSpeechEndCount, setPreviewSpeechEndCount] = useState(0);
  const [lastPreviewAudioChunk, setLastPreviewAudioChunk] =
    useState<PreviewAudioChunk | null>(null);
  const [previewAudioChunkQueueVersion, setPreviewAudioChunkQueueVersion] =
    useState(0);
  const [utteranceCount, setUtteranceCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const isMountedRef = useRef(true);
  const isMonitoringRef = useRef(false);
  const isStartingRecorderRef = useRef(false);
  const isStoppingRecorderRef = useRef(false);
  const lastUtteranceFilePathRef = useRef<string | null>(null);
  const previewAudioChunksRef = useRef<PreviewAudioChunk[]>([]);
  const ttsRouteSettleTimerRef = useRef<TimeoutHandle | null>(null);
  const ttsRouteSettleResolveRef = useRef<(() => void) | null>(null);
  const startGenerationRef = useRef(0);

  const clearTtsRouteSettleTimer = useCallback(() => {
    if (ttsRouteSettleTimerRef.current) {
      clearTimeout(ttsRouteSettleTimerRef.current);
      ttsRouteSettleTimerRef.current = null;
    }
    ttsRouteSettleResolveRef.current?.();
    ttsRouteSettleResolveRef.current = null;
  }, []);

  const discardPendingSpeech = useCallback(() => {
    lastUtteranceFilePathRef.current = null;
    if (isMountedRef.current) {
      setIsSpeechActive(false);
      setSpeechSampleCount(0);
      setLastUtteranceFilePath(null);
      setLastUtteranceSampleCount(0);
      setLastUtteranceDurationMs(0);
      setLastCaptureMetrics(null);
      setLastDebugFiles(null);
    }

    NativeVadRecorder?.discardPendingSpeech().catch(() => undefined);
  }, []);

  const startMonitoring = useCallback(async () => {
    if (
      isMonitoringRef.current ||
      isStartingRecorderRef.current ||
      isStoppingRecorderRef.current
    ) {
      return;
    }

    const recorder = hasNativeRecorder();
    const hasPermission = await recorder.hasRecordAudioPermission();

    if (!hasPermission) {
      const permissionErrorMessage =
        '마이크 권한이 필요해요. 설정에서 마이크 권한을 허용해 주세요.';
      if (isMountedRef.current) {
        setError(permissionErrorMessage);
      }
      throw new Error(permissionErrorMessage);
    }

    clearTtsRouteSettleTimer();
    isStartingRecorderRef.current = true;
    const startGeneration = startGenerationRef.current + 1;
    startGenerationRef.current = startGeneration;

    try {
      await new Promise<void>((resolve) => {
        ttsRouteSettleResolveRef.current = resolve;
        ttsRouteSettleTimerRef.current = setTimeout(() => {
          ttsRouteSettleTimerRef.current = null;
          ttsRouteSettleResolveRef.current = null;
          resolve();
        }, TTS_ROUTE_SETTLE_DELAY_MS);
      });

      if (startGenerationRef.current !== startGeneration) {
        return;
      }

      await recorder.start({
        debugArtifactsEnabled: true,
        frameLength: FRAME_LENGTH,
        levelEventIntervalMs: LEVEL_EVENT_INTERVAL_MS,
        maxUtteranceMs: MAX_UTTERANCE_DURATION_MS,
        noiseFloorMarginDb: NOISE_FLOOR_MARGIN_DB,
        outputSampleRate: OUTPUT_SAMPLE_RATE,
        preRollMs: PRE_ROLL_DURATION_MS,
        silenceKeepMs: SILENCE_KEEP_DURATION_MS,
        silenceMs: SILENCE_DURATION_MS,
        startupDiscardMs: STARTUP_DISCARD_DURATION_MS,
        voiceThresholdDb: VOICE_THRESHOLD_DB,
      });

      isMonitoringRef.current = true;
      if (isMountedRef.current) {
        setError(null);
        setIsMonitoring(true);
        setIsRecording(true);
        setIsSpeechActive(false);
        setLastDb(null);
        setFrameCount(0);
        setSpeechSampleCount(0);
      }
    } catch (startError) {
      isMonitoringRef.current = false;
      const errorMessage = getErrorMessage(startError);
      if (isMountedRef.current) {
        setError(errorMessage);
        setIsMonitoring(false);
        setIsRecording(false);
      }
      throw new Error(errorMessage);
    } finally {
      isStartingRecorderRef.current = false;
    }
  }, [clearTtsRouteSettleTimer]);

  const stopMonitoring = useCallback(
    async (options?: StopMonitoringOptions) => {
      if (isStoppingRecorderRef.current) {
        return;
      }

      clearTtsRouteSettleTimer();
      startGenerationRef.current += 1;
      isStoppingRecorderRef.current = true;
      isMonitoringRef.current = false;

      try {
        await NativeVadRecorder?.stop({
          commitPendingSpeech: options?.commitPendingSpeech ?? true,
        });
      } catch (stopError) {
        if (isMountedRef.current) {
          setError(getErrorMessage(stopError));
        }
      } finally {
        isStoppingRecorderRef.current = false;
        if (isMountedRef.current) {
          setIsMonitoring(false);
          setIsRecording(false);
          setIsSpeechActive(false);
          setSpeechSampleCount(0);
        }
      }
    },
    [clearTtsRouteSettleTimer],
  );

  const getLastUtteranceSamples = useCallback(() => {
    return [];
  }, []);

  const getLastUtteranceWavBytes = useCallback(() => {
    return new Uint8Array();
  }, []);

  const getLastUtteranceFilePath = useCallback(() => {
    return lastUtteranceFilePathRef.current;
  }, []);

  const drainPreviewAudioChunks = useCallback(() => {
    const chunks = previewAudioChunksRef.current;
    previewAudioChunksRef.current = [];
    return chunks;
  }, []);

  useEffect(() => {
    if (!nativeRecorderEmitter) {
      return undefined;
    }

    const subscriptions: EmitterSubscription[] = [
      nativeRecorderEmitter.addListener(
        'NativeVadRecorderLevel',
        (event: NativeLevelEvent) => {
          if (!isMountedRef.current) {
            return;
          }

          if (typeof event.db === 'number') {
            setLastDb(event.db);
          }
          if (typeof event.frameCount === 'number') {
            setFrameCount(event.frameCount);
          }
          if (typeof event.speechActive === 'boolean') {
            setIsSpeechActive(event.speechActive);
          }
        },
      ),
      nativeRecorderEmitter.addListener(
        'NativeVadRecorderState',
        (event: NativeStateEvent) => {
          if (!isMountedRef.current) {
            return;
          }

          isMonitoringRef.current = event.state !== 'stopped';
          setIsRecording(
            event.state === 'recording' || event.state === 'speech',
          );
          setIsMonitoring(event.state !== 'stopped');
          setIsSpeechActive(event.state === 'speech');
          if (typeof event.db === 'number') {
            setLastDb(event.db);
          }
        },
      ),
      nativeRecorderEmitter.addListener(
        'NativeVadRecorderSpeechStarted',
        () => {
          if (!isMountedRef.current) {
            return;
          }

          setPreviewSpeechStartCount((previous) => previous + 1);
          previewAudioChunksRef.current = [];
          setLastPreviewAudioChunk(null);
          setPreviewAudioChunkQueueVersion((previous) => previous + 1);
        },
      ),
      nativeRecorderEmitter.addListener(
        'NativeVadRecorderAudioChunk',
        (event: NativeAudioChunkEvent) => {
          if (!isMountedRef.current || event.encoding !== 'PCM16LE') {
            return;
          }

          previewAudioChunksRef.current.push(event);
          setLastPreviewAudioChunk(event);
          setPreviewAudioChunkQueueVersion((previous) => previous + 1);
        },
      ),
      nativeRecorderEmitter.addListener(
        'NativeVadRecorderSpeechFinalized',
        (event: NativeSpeechFinalizedEvent) => {
          const filePath = event.filePath ?? null;
          lastUtteranceFilePathRef.current = filePath;

          if (!isMountedRef.current) {
            return;
          }

          setLastUtteranceFilePath(filePath);
          setLastUtteranceSampleCount(event.sampleCount ?? 0);
          setLastUtteranceDurationMs(Math.round(event.durationMs ?? 0));
          setSpeechSampleCount(0);
          setLastCaptureMetrics(event.metrics ?? null);
          setLastDebugFiles(event.debugFiles ?? null);
          setPreviewSpeechEndCount((previous) => previous + 1);
          setUtteranceCount((previous) => previous + 1);
        },
      ),
      nativeRecorderEmitter.addListener(
        'NativeVadRecorderError',
        (event: { message?: string }) => {
          if (isMountedRef.current) {
            isMonitoringRef.current = false;
            isStartingRecorderRef.current = false;
            isStoppingRecorderRef.current = false;
            setIsMonitoring(false);
            setIsRecording(false);
            setIsSpeechActive(false);
            setError(getErrorMessage(new Error(event.message ?? '')));
          }
        },
      ),
    ];

    return () => {
      subscriptions.forEach((subscription) => subscription.remove());
    };
  }, []);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      isMonitoringRef.current = false;
      clearTtsRouteSettleTimer();
      NativeVadRecorder?.stop({ commitPendingSpeech: false }).catch(
        () => undefined,
      );
    };
  }, [clearTtsRouteSettleTimer]);

  return {
    isMonitoring,
    isRecording,
    isSpeechActive,
    lastDb,
    frameCount,
    speechSampleCount,
    lastUtteranceSampleCount,
    lastUtteranceDurationMs,
    lastUtteranceFilePath,
    lastCaptureMetrics,
    lastDebugFiles,
    previewSpeechStartCount,
    previewSpeechEndCount,
    lastPreviewAudioChunk,
    previewAudioChunkQueueVersion,
    utteranceCount,
    error,
    getLastUtteranceSamples,
    getLastUtteranceWavBytes,
    getLastUtteranceFilePath,
    drainPreviewAudioChunks,
    discardPendingSpeech,
    startMonitoring,
    stopMonitoring,
  };
}

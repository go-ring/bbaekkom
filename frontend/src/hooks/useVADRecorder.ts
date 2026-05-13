import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import {
  VoiceProcessor,
  type VoiceProcessorErrorListener,
  type VoiceProcessorFrameListener,
} from '@picovoice/react-native-voice-processor';
import { encodePcmToWav } from '../utils/encodePcmToWav';

type TimeoutHandle = ReturnType<typeof setTimeout>;

type StopMonitoringOptions = {
  commitPendingSpeech?: boolean;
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
  utteranceCount: number;
  error: string | null;
  getLastUtteranceSamples: () => number[];
  getLastUtteranceWavBytes: () => Uint8Array;
  getRecordedWavBytes: () => Uint8Array;
  discardPendingSpeech: () => void;
  startMonitoring: () => Promise<void>;
  stopMonitoring: (options?: StopMonitoringOptions) => Promise<void>;
};

const SAMPLE_RATE = 16000;
const FRAME_LENGTH = 512;
const VOICE_THRESHOLD_DB = -38;
const NOISE_FLOOR_MARGIN_DB = 12;
const NOISE_FLOOR_RISE_ALPHA = 0.02;
const NOISE_FLOOR_FALL_ALPHA = 0.12;
const PRE_ROLL_DURATION_MS = 500;
const SILENCE_DURATION_MS = 1500;
const DEBUG_UPDATE_INTERVAL_MS = 250;
const RECORDING_WATCHDOG_INTERVAL_MS = 500;
const PRE_ROLL_MAX_SAMPLES = Math.floor(
  SAMPLE_RATE * (PRE_ROLL_DURATION_MS / 1000),
);

function calculateRmsDb(frame: readonly number[]): number {
  if (frame.length === 0) {
    return -Infinity;
  }

  const sumSquares = frame.reduce((sum, sample) => {
    const normalizedSample = sample / 32768;
    return sum + normalizedSample * normalizedSample;
  }, 0);
  const rms = Math.sqrt(sumSquares / frame.length);

  return 20 * Math.log10(Math.max(rms, 1e-8));
}

function appendPreRollFrame(
  preRollBuffer: number[][],
  frame: number[],
  sampleCountRef: MutableRefObject<number>,
) {
  preRollBuffer.push(frame);
  sampleCountRef.current += frame.length;

  while (
    sampleCountRef.current > PRE_ROLL_MAX_SAMPLES &&
    preRollBuffer.length > 0
  ) {
    const overflow = sampleCountRef.current - PRE_ROLL_MAX_SAMPLES;
    const firstFrame = preRollBuffer[0];

    if (firstFrame.length <= overflow) {
      sampleCountRef.current -= firstFrame.length;
      preRollBuffer.shift();
    } else {
      preRollBuffer[0] = firstFrame.slice(overflow);
      sampleCountRef.current -= overflow;
    }
  }
}

function flattenFrames(frames: readonly number[][]): number[] {
  const totalLength = frames.reduce((sum, frame) => sum + frame.length, 0);
  const samples = new Array<number>(totalLength);
  let offset = 0;

  frames.forEach((frame) => {
    frame.forEach((sample) => {
      samples[offset] = sample;
      offset += 1;
    });
  });

  return samples;
}

function normalizeFrame(rawFrame: readonly number[]): number[] {
  return rawFrame.map((sample) =>
    Math.max(-32768, Math.min(32767, Math.trunc(sample))),
  );
}

function getAdaptiveVoiceThresholdDb(noiseFloorDb: number | null): number {
  if (noiseFloorDb === null) {
    return VOICE_THRESHOLD_DB;
  }

  return Math.max(VOICE_THRESHOLD_DB, noiseFloorDb + NOISE_FLOOR_MARGIN_DB);
}

function smoothNoiseFloorDb(
  previousNoiseFloorDb: number | null,
  currentDb: number,
): number {
  if (previousNoiseFloorDb === null) {
    return currentDb;
  }

  const alpha =
    currentDb > previousNoiseFloorDb
      ? NOISE_FLOOR_RISE_ALPHA
      : NOISE_FLOOR_FALL_ALPHA;

  return previousNoiseFloorDb + (currentDb - previousNoiseFloorDb) * alpha;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const message = error.message.toLowerCase();

    if (message.includes('permission')) {
      return '마이크 권한이 필요해요. 설정에서 마이크 권한을 허용해 주세요.';
    }

    if (message.includes('record') || message.includes('microphone')) {
      return '마이크를 사용할 수 없어요. 잠시 후 다시 시도해 주세요.';
    }
  }

  return '음성 녹음 중 문제가 발생했어요. 다시 시도해 주세요.';
}

function samplesToDurationMs(sampleCount: number): number {
  return Math.round((sampleCount / SAMPLE_RATE) * 1000);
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
  const [utteranceCount, setUtteranceCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const voiceProcessorRef = useRef(VoiceProcessor.instance);
  const preRollBufferRef = useRef<number[][]>([]);
  const preRollSampleCountRef = useRef(0);
  // TODO: 정식 음성 플로우에서 버튼 녹음 전체 파일 업로드를 쓰지 않게 되면 제거합니다.
  const recordingBufferRef = useRef<number[]>([]);
  const speechBufferRef = useRef<number[]>([]);
  const lastUtteranceSamplesRef = useRef<number[]>([]);
  const silenceTimerRef = useRef<TimeoutHandle | null>(null);
  const recordingWatchdogRef = useRef<TimeoutHandle | null>(null);
  const isSpeechActiveRef = useRef(false);
  const isMonitoringRef = useRef(false);
  const isStartingRecorderRef = useRef(false);
  const isMountedRef = useRef(true);
  const frameCountRef = useRef(0);
  const lastDebugUpdateRef = useRef(0);
  const noiseFloorDbRef = useRef<number | null>(null);
  const frameListenerRef = useRef<VoiceProcessorFrameListener | null>(null);
  const errorListenerRef = useRef<VoiceProcessorErrorListener | null>(null);
  const finalizeSpeechRef = useRef<() => void>(() => undefined);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearRecordingWatchdog = useCallback(() => {
    if (recordingWatchdogRef.current) {
      clearInterval(recordingWatchdogRef.current);
      recordingWatchdogRef.current = null;
    }
  }, []);

  const clearPreRoll = useCallback(() => {
    preRollBufferRef.current = [];
    preRollSampleCountRef.current = 0;
  }, []);

  const resetSpeechState = useCallback(() => {
    clearSilenceTimer();
    isSpeechActiveRef.current = false;
    speechBufferRef.current = [];

    if (isMountedRef.current) {
      setIsSpeechActive(false);
      setSpeechSampleCount(0);
    }
  }, [clearSilenceTimer]);

  const discardPendingSpeech = useCallback(() => {
    clearPreRoll();
    resetSpeechState();
  }, [clearPreRoll, resetSpeechState]);

  const ensureRecorderRunning = useCallback(async () => {
    if (!isMonitoringRef.current || isStartingRecorderRef.current) {
      return;
    }

    try {
      const isRecordingNow = await voiceProcessorRef.current.isRecording();

      if (isMountedRef.current) {
        setIsRecording(isRecordingNow);
      }

      if (!isRecordingNow) {
        isStartingRecorderRef.current = true;
        await voiceProcessorRef.current.start(FRAME_LENGTH, SAMPLE_RATE);

        if (isMountedRef.current) {
          setIsRecording(true);
        }
      }
    } catch (restartError) {
      if (isMountedRef.current) {
        setError(getErrorMessage(restartError));
        setIsMonitoring(false);
      }
      isMonitoringRef.current = false;
    } finally {
      isStartingRecorderRef.current = false;
    }
  }, []);

  const startRecordingWatchdog = useCallback(() => {
    clearRecordingWatchdog();
    recordingWatchdogRef.current = setInterval(() => {
      ensureRecorderRunning().catch(() => undefined);
    }, RECORDING_WATCHDOG_INTERVAL_MS);
  }, [clearRecordingWatchdog, ensureRecorderRunning]);

  const finalizeSpeech = useCallback(() => {
    if (!isSpeechActiveRef.current) {
      return;
    }

    const pcmSamples = speechBufferRef.current.slice();
    lastUtteranceSamplesRef.current = pcmSamples;

    if (isMountedRef.current) {
      setLastUtteranceSampleCount(pcmSamples.length);
      setLastUtteranceDurationMs(samplesToDurationMs(pcmSamples.length));
      setUtteranceCount((previous) => previous + 1);
    }

    resetSpeechState();
    ensureRecorderRunning().catch(() => undefined);
  }, [ensureRecorderRunning, resetSpeechState]);

  finalizeSpeechRef.current = finalizeSpeech;

  const handleFrame = useCallback(
    (rawFrame: number[]) => {
      if (!isMonitoringRef.current) {
        return;
      }

      const frame = normalizeFrame(rawFrame);
      recordingBufferRef.current.push(...frame);
      const db = calculateRmsDb(frame);
      const voiceThresholdDb = getAdaptiveVoiceThresholdDb(
        noiseFloorDbRef.current,
      );
      const isVoice = db >= voiceThresholdDb;
      frameCountRef.current += 1;

      if (!isVoice && !isSpeechActiveRef.current && Number.isFinite(db)) {
        noiseFloorDbRef.current = smoothNoiseFloorDb(
          noiseFloorDbRef.current,
          db,
        );
      }

      const now = Date.now();
      if (
        isMountedRef.current &&
        now - lastDebugUpdateRef.current >= DEBUG_UPDATE_INTERVAL_MS
      ) {
        lastDebugUpdateRef.current = now;
        setLastDb(db);
        setFrameCount(frameCountRef.current);
        setIsSpeechActive(isSpeechActiveRef.current);
        setSpeechSampleCount(speechBufferRef.current.length);
      }

      const storePreRollFrame = () => {
        appendPreRollFrame(
          preRollBufferRef.current,
          frame,
          preRollSampleCountRef,
        );
      };

      if (isVoice) {
        clearSilenceTimer();

        if (!isSpeechActiveRef.current) {
          isSpeechActiveRef.current = true;
          if (isMountedRef.current) {
            setIsSpeechActive(true);
          }
          speechBufferRef.current = [
            ...flattenFrames(preRollBufferRef.current),
            ...frame,
          ];
          storePreRollFrame();
          return;
        }

        speechBufferRef.current.push(...frame);
        storePreRollFrame();
        return;
      }

      if (!isSpeechActiveRef.current) {
        storePreRollFrame();
        return;
      }

      speechBufferRef.current.push(...frame);
      storePreRollFrame();

      if (!silenceTimerRef.current) {
        silenceTimerRef.current = setTimeout(() => {
          finalizeSpeechRef.current();
        }, SILENCE_DURATION_MS);
      }
    },
    [clearSilenceTimer],
  );

  const removeListeners = useCallback(() => {
    const voiceProcessor = voiceProcessorRef.current;

    if (frameListenerRef.current) {
      voiceProcessor.removeFrameListener(frameListenerRef.current);
      frameListenerRef.current = null;
    }

    if (errorListenerRef.current) {
      voiceProcessor.removeErrorListener(errorListenerRef.current);
      errorListenerRef.current = null;
    }
  }, []);

  const startMonitoring = useCallback(async () => {
    if (isMonitoringRef.current) {
      return;
    }

    const voiceProcessor = voiceProcessorRef.current;
    const hasPermission = await voiceProcessor.hasRecordAudioPermission();

    if (!hasPermission) {
      const permissionErrorMessage =
        '마이크 권한이 필요해요. 설정에서 마이크 권한을 허용해 주세요.';

      if (isMountedRef.current) {
        setError(permissionErrorMessage);
      }
      throw new Error(permissionErrorMessage);
    }

    clearPreRoll();
    recordingBufferRef.current = [];
    noiseFloorDbRef.current = null;
    frameCountRef.current = 0;
    lastDebugUpdateRef.current = 0;
    if (isMountedRef.current) {
      setLastDb(null);
      setFrameCount(0);
      setSpeechSampleCount(0);
    }
    resetSpeechState();

    frameListenerRef.current = handleFrame;
    errorListenerRef.current = (voiceError) => {
      if (isMountedRef.current) {
        setError(getErrorMessage(voiceError));
      }
    };

    voiceProcessor.addFrameListener(frameListenerRef.current);
    voiceProcessor.addErrorListener(errorListenerRef.current);

    try {
      isMonitoringRef.current = true;
      await voiceProcessor.start(FRAME_LENGTH, SAMPLE_RATE);

      if (isMountedRef.current) {
        setError(null);
        setIsMonitoring(true);
        setIsRecording(true);
      }
      startRecordingWatchdog();
    } catch (startError) {
      isMonitoringRef.current = false;
      removeListeners();

      const errorMessage = getErrorMessage(startError);
      if (isMountedRef.current) {
        setError(errorMessage);
      }
      throw new Error(errorMessage);
    }
  }, [
    clearPreRoll,
    handleFrame,
    removeListeners,
    resetSpeechState,
    startRecordingWatchdog,
  ]);

  const stopMonitoring = useCallback(async (options?: StopMonitoringOptions) => {
    const shouldCommitPendingSpeech = options?.commitPendingSpeech ?? true;

    isMonitoringRef.current = false;
    clearRecordingWatchdog();
    if (shouldCommitPendingSpeech) {
      finalizeSpeechRef.current();
    }
    resetSpeechState();
    removeListeners();

    try {
      if (await voiceProcessorRef.current.isRecording()) {
        await voiceProcessorRef.current.stop();
      }
    } catch (stopError) {
      if (isMountedRef.current) {
        setError(getErrorMessage(stopError));
      }
    } finally {
      if (isMountedRef.current) {
        setIsMonitoring(false);
        setIsRecording(false);
      }
    }
  }, [clearRecordingWatchdog, removeListeners, resetSpeechState]);

  const getLastUtteranceSamples = useCallback(() => {
    return lastUtteranceSamplesRef.current.slice();
  }, []);

  const getLastUtteranceWavBytes = useCallback(() => {
    return encodePcmToWav(lastUtteranceSamplesRef.current, {
      sampleRate: SAMPLE_RATE,
      channels: 1,
      bitsPerSample: 16,
    });
  }, []);

  // TODO: 추후 삭제 예정
  const getRecordedWavBytes = useCallback(() => {
    // TODO: 정식 오디오 캡처 소스로 대체한 뒤 getRecordedWavBytes를 제거합니다.
    return encodePcmToWav(recordingBufferRef.current, {
      sampleRate: SAMPLE_RATE,
      channels: 1,
      bitsPerSample: 16,
    });
  }, []);

  useEffect(() => {
    const voiceProcessor = voiceProcessorRef.current;

    return () => {
      isMountedRef.current = false;
      isMonitoringRef.current = false;
      clearRecordingWatchdog();
      resetSpeechState();
      removeListeners();
      voiceProcessor.stop().catch(() => undefined);
    };
  }, [clearRecordingWatchdog, removeListeners, resetSpeechState]);

  return {
    isMonitoring,
    isRecording,
    isSpeechActive,
    lastDb,
    frameCount,
    speechSampleCount,
    lastUtteranceSampleCount,
    lastUtteranceDurationMs,
    utteranceCount,
    error,
    getLastUtteranceSamples,
    getLastUtteranceWavBytes,
    getRecordedWavBytes,
    discardPendingSpeech,
    startMonitoring,
    stopMonitoring,
  };
}

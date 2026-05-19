import { BASE_URL } from '../api';
import type { PreviewAudioChunk } from '../../hooks/useVADRecorder';
import { AppState, type AppStateStatus } from 'react-native';

const PREVIEW_WS_RECONNECT_INITIAL_DELAY_MS = 800;
const PREVIEW_WS_RECONNECT_MAX_DELAY_MS = 8000;
const PREVIEW_WS_HEARTBEAT_INTERVAL_MS = 20000;
const PREVIEW_WS_STALE_TIMEOUT_MS = PREVIEW_WS_HEARTBEAT_INTERVAL_MS * 2.5;
const MAX_PENDING_PREVIEW_MESSAGES = 80;

export type PreviewConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'unavailable'
  | 'closed';

export type SttPreviewEvent = {
  chatSessionId: string;
  transcript: string;
  isFinal: boolean;
  sequence: number;
  stability?: number;
  provider?: string;
};

export type PreviewWebSocketParams = {
  profileId: number;
  chatSessionId: string;
  accessToken?: string | null;
  onError?: (message: string) => void;
  onStatusChange?: (status: PreviewConnectionStatus) => void;
  onPreview?: (event: SttPreviewEvent) => void;
};

export type PreviewWebSocketClient = {
  close: () => void;
  sendSpeechStart: () => void;
  sendAudioChunk: (chunk: PreviewAudioChunk) => void;
  sendSpeechEnd: () => void;
  updateHandlers: (handlers: Partial<PreviewWebSocketParams>) => void;
};

export function openConversationPreviewWebSocket({
  profileId,
  chatSessionId,
  accessToken,
  onError,
  onStatusChange,
  onPreview,
}: PreviewWebSocketParams): PreviewWebSocketClient {
  let handlers: Partial<PreviewWebSocketParams> = {
    onError,
    onStatusChange,
    onPreview,
  };
  let didClose = false;
  let speechStarted = false;
  let latestSequence = 0;
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let appState: AppStateStatus = AppState.currentState;
  let lastPongAt = Date.now();
  const pendingMessages: Array<string | ArrayBuffer> = [];
  let ws: WebSocket | null = null;
  const appStateSubscription = AppState.addEventListener(
    'change',
    handleAppStateChange,
  );

  openSocket();

  function openSocket() {
    if (didClose) {
      return;
    }

    const nextSocket = new WebSocket(
      createPreviewWebSocketUrl({ accessToken, chatSessionId, profileId }),
    );
    ws = nextSocket;
    handlers.onStatusChange?.('connecting');

    nextSocket.onopen = () => {
      if (didClose || ws !== nextSocket) {
        return;
      }

      reconnectAttempt = 0;
      lastPongAt = Date.now();
      clearReconnectTimer();
      startHeartbeat();
      if (speechStarted) {
        latestSequence = 0;
        nextSocket.send(JSON.stringify(createSpeechStartPayload()));
      }
      flushPendingMessages();
    };

    nextSocket.onmessage = (event) => {
      if (didClose || ws !== nextSocket || typeof event.data !== 'string') {
        return;
      }

      try {
        const message = JSON.parse(event.data) as {
          type?: string;
          data?: Partial<SttPreviewEvent> & { message?: string };
        };

        if (message.type === 'error') {
          handlers.onError?.(String(message.data?.message ?? 'Preview is unavailable.'));
          handlers.onStatusChange?.('unavailable');
          return;
        }

        if (message.type === 'connected' || message.type === 'listening') {
          handlers.onStatusChange?.('connected');
          return;
        }

        if (message.type === 'pong') {
          lastPongAt = Date.now();
          return;
        }

        if (message.type !== 'stt_preview') {
          return;
        }

        const sequence = Number(message.data?.sequence ?? 0);
        if (sequence < latestSequence) {
          return;
        }

        latestSequence = sequence;
        handlers.onPreview?.({
          chatSessionId,
          transcript: String(message.data?.transcript ?? ''),
          isFinal: Boolean(message.data?.isFinal ?? false),
          sequence,
          stability:
            typeof message.data?.stability === 'number'
              ? message.data.stability
              : undefined,
          provider: message.data?.provider,
        });
      } catch {
        // Preview is best-effort; malformed preview frames must not affect final STT.
      }
    };

    nextSocket.onerror = () => {
      if (didClose || ws !== nextSocket) {
        return;
      }

      handlers.onError?.('Preview websocket connection failed.');
      handlers.onStatusChange?.('unavailable');
    };

    nextSocket.onclose = () => {
      if (ws !== nextSocket) {
        return;
      }

      stopHeartbeat();
      ws = null;
      if (didClose) {
        pendingMessages.length = 0;
        return;
      }

      handlers.onStatusChange?.('closed');
      scheduleReconnect();
    };
  }

  function sendJson(payload: unknown) {
    if (didClose) {
      return;
    }

    sendOrQueue(JSON.stringify(payload));
  }

  function sendOrQueue(payload: string | ArrayBuffer) {
    if (didClose) {
      return;
    }

    if (!ws || ws.readyState === WebSocket.CLOSING || ws.readyState === WebSocket.CLOSED) {
      scheduleReconnect(0);
    }

    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(payload);
      return;
    }

    if (ws?.readyState === WebSocket.CONNECTING) {
      pendingMessages.push(payload);
      if (pendingMessages.length > MAX_PENDING_PREVIEW_MESSAGES) {
        pendingMessages.shift();
      }
      return;
    }

    pendingMessages.push(payload);
    if (pendingMessages.length > MAX_PENDING_PREVIEW_MESSAGES) {
      pendingMessages.shift();
    }
  }

  function flushPendingMessages() {
    while (!didClose && ws?.readyState === WebSocket.OPEN && pendingMessages.length > 0) {
      const payload = pendingMessages.shift();
      if (payload) {
        ws.send(payload);
      }
    }
  }

  function scheduleReconnect(delayOverrideMs?: number) {
    if (didClose || reconnectTimer) {
      return;
    }

    const delay = delayOverrideMs ?? Math.min(
      PREVIEW_WS_RECONNECT_INITIAL_DELAY_MS * 2 ** reconnectAttempt,
      PREVIEW_WS_RECONNECT_MAX_DELAY_MS,
    );
    reconnectAttempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      openSocket();
    }, delay);
  }

  function clearReconnectTimer() {
    if (!reconnectTimer) {
      return;
    }

    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        return;
      }

      if (Date.now() - lastPongAt > PREVIEW_WS_STALE_TIMEOUT_MS) {
        ws.close();
        scheduleReconnect(0);
        return;
      }

      sendJson({ type: 'ping' });
    }, PREVIEW_WS_HEARTBEAT_INTERVAL_MS);
  }

  function stopHeartbeat() {
    if (!heartbeatTimer) {
      return;
    }

    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  function createSpeechStartPayload() {
    return {
      type: 'speech_start',
      data: {
        sampleRate: 16000,
        channelCount: 1,
        encoding: 'PCM16LE',
        timestamp: Date.now(),
      },
    };
  }

  function handleAppStateChange(nextAppState: AppStateStatus) {
    appState = nextAppState;
    if (didClose || appState !== 'active') {
      return;
    }

    if (!ws || ws.readyState === WebSocket.CLOSING || ws.readyState === WebSocket.CLOSED) {
      scheduleReconnect(0);
    }
  }

  return {
    close: () => {
      didClose = true;
      clearReconnectTimer();
      stopHeartbeat();
      appStateSubscription.remove();
      pendingMessages.length = 0;
      handlers.onStatusChange?.('closed');
      ws?.close();
      ws = null;
    },
    sendSpeechStart: () => {
      if (speechStarted) {
        return;
      }

      speechStarted = true;
      latestSequence = 0;
      if (ws?.readyState === WebSocket.OPEN) {
        sendJson(createSpeechStartPayload());
        return;
      }

      scheduleReconnect(0);
    },
    sendAudioChunk: (chunk: PreviewAudioChunk) => {
      if (!speechStarted || didClose) {
        return;
      }
      if (
        chunk.sampleRate !== 16000 ||
        chunk.encoding !== 'PCM16LE'
      ) {
        handlers.onError?.('Preview audio format is invalid.');
        return;
      }

      sendOrQueue(base64ToArrayBuffer(chunk.pcmBase64));
    },
    sendSpeechEnd: () => {
      if (!speechStarted) {
        return;
      }

      sendJson({
        type: 'speech_end',
        data: {
          timestamp: Date.now(),
        },
      });
      speechStarted = false;
    },
    updateHandlers: (nextHandlers) => {
      handlers = {
        ...handlers,
        ...nextHandlers,
      };
    },
  };
}

function createPreviewWebSocketUrl({
  profileId,
  chatSessionId,
  accessToken,
}: {
  profileId: number;
  chatSessionId: string;
  accessToken?: string | null;
}) {
  const baseUrl = BASE_URL ?? '';
  const wsBaseUrl = baseUrl.replace(/^http:/, 'ws:')
    .replace(/^https:/, 'wss:')
    .replace(/\/api\/v1\/?$/, '/ws/v1')
    .replace(/\/$/, '');
  const query = accessToken ? `?token=${encodeURIComponent(accessToken)}` : '';

  return `${wsBaseUrl}/profiles/${profileId}/chats/${chatSessionId}/preview${query}`;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  // eslint-disable-next-line no-div-regex
  const sanitized = base64.replace(/=+$/, '');
  const bytes: number[] = [];

  /* eslint-disable no-bitwise */
  for (let index = 0; index < sanitized.length; index += 4) {
    const encoded1 = alphabet.indexOf(sanitized[index] ?? 'A');
    const encoded2 = alphabet.indexOf(sanitized[index + 1] ?? 'A');
    const encoded3 = alphabet.indexOf(sanitized[index + 2] ?? 'A');
    const encoded4 = alphabet.indexOf(sanitized[index + 3] ?? 'A');
    const triplet =
      (encoded1 << 18) | (encoded2 << 12) | (encoded3 << 6) | encoded4;

    bytes.push((triplet >> 16) & 0xff);
    if (index + 2 < sanitized.length) {
      bytes.push((triplet >> 8) & 0xff);
    }
    if (index + 3 < sanitized.length) {
      bytes.push(triplet & 0xff);
    }
  }
  /* eslint-enable no-bitwise */

  return new Uint8Array(bytes).buffer;
}

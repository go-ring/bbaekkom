import { AppState, type AppStateStatus } from 'react-native';
import EventSource, { type EventSourceEvent } from 'react-native-sse';
import { BASE_URL } from '../api';
import { refreshAuthTokens } from '../../services/tokenRefreshService';
import { useAuthStore } from '../../store/useAuthStore';
import type {
  ChatConversationEvent,
  ChatSseEventName,
  ChatSseEndEvent,
  ChatSseInitEvent,
  ConversationSubscription,
  SubscribeConversationParams,
} from '../../types/conversation';

const SSE_RECONNECT_INITIAL_DELAY_MS = 1000;
const SSE_RECONNECT_MAX_DELAY_MS = 30000;
const SSE_RECONNECTING_NOTICE_DELAY_MS = 3000;

export function subscribeConversation({
  profileId,
  chatSessionId,
  accessToken,
  onInit,
  onConversation,
  onEnd,
  onError,
  onReconnected,
  onReconnecting,
}: SubscribeConversationParams): ConversationSubscription {
  let handlers: Partial<SubscribeConversationParams> = {
    onInit,
    onConversation,
    onEnd,
    onError,
    onReconnected,
    onReconnecting,
  };
  let didClose = false;
  let didRetryAuth = false;
  let currentEventSource: EventSource<ChatSseEventName> | null = null;
  let currentAccessToken = useAuthStore.getState().accessToken ?? accessToken;
  let reconnectAttempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectingNoticeTimer: ReturnType<typeof setTimeout> | null = null;
  let appState: AppStateStatus = AppState.currentState;
  let isRecoveringConnection = false;
  let shouldReconnectOnForeground = false;

  const url = `${BASE_URL}/profiles/${profileId}/chats/${chatSessionId}/subscribe`;

  function openConnection(nextAccessToken?: string | null) {
    if (didClose) {
      return;
    }

    currentAccessToken = nextAccessToken;

    const eventSource = new EventSource<ChatSseEventName>(url, {
      headers: {
        ...(nextAccessToken
          ? { Authorization: `Bearer ${nextAccessToken}` }
          : {}),
        Accept: 'text/event-stream',
      },
      pollingInterval: 0,
      timeoutBeforeConnection: 0,
    });

    currentEventSource = eventSource;

    eventSource.addEventListener('init', (event) => {
      const wasRecoveringConnection = isRecoveringConnection;

      didRetryAuth = false;
      reconnectAttempt = 0;
      isRecoveringConnection = false;
      shouldReconnectOnForeground = false;
      clearReconnectingNoticeTimer();
      handleEventData<ChatSseInitEvent>(
        event,
        handlers.onInit,
        handlers.onError,
      );

      if (wasRecoveringConnection) {
        handlers.onReconnected?.();
      }
    });

    eventSource.addEventListener('conversation', (event) => {
      handleEventData<ChatConversationEvent>(
        event,
        handlers.onConversation,
        handlers.onError,
      );
    });

    eventSource.addEventListener('end', (event) => {
      handleEventData<ChatSseEndEvent>(
        event,
        handlers.onEnd,
        handlers.onError,
      );
      didClose = true;
      shouldReconnectOnForeground = false;
      clearReconnectTimer();
      clearReconnectingNoticeTimer();
      appStateSubscription.remove();
      eventSource.close();
    });

    eventSource.addEventListener('error', (event) => {
      handleSseError(event, eventSource).catch((error) => {
        if (!didClose) {
          didClose = true;
          handlers.onError?.(
            error instanceof Error ? error : new Error('SSE connection error.'),
          );
          clearReconnectTimer();
          clearReconnectingNoticeTimer();
          appStateSubscription.remove();
          eventSource.close();
        }
      });
    });
  }

  async function handleSseError(
    event: EventSourceEvent<'error'>,
    eventSource: EventSource<ChatSseEventName>,
  ) {
    if (didClose || currentEventSource !== eventSource) {
      return;
    }

    if (isUnauthorizedError(event) && !didRetryAuth) {
      didRetryAuth = true;
      eventSource.removeAllEventListeners();
      eventSource.close();

      try {
        const refreshed = await refreshAuthTokens();

        if (!didClose) {
          openConnection(refreshed.accessToken);
        }
      } catch (refreshError) {
        if (!didClose) {
          didClose = true;
          shouldReconnectOnForeground = false;
          clearReconnectTimer();
          clearReconnectingNoticeTimer();
          appStateSubscription.remove();
          handlers.onError?.(
            refreshError instanceof Error
              ? refreshError
              : new Error('SSE authentication failed.'),
          );
        }
      }
      return;
    }

    handleRetryableError(event, eventSource);
  }

  function handleRetryableError(
    event: EventSourceEvent<'error'>,
    eventSource: EventSource<ChatSseEventName>,
  ) {
    if (didClose || currentEventSource !== eventSource) {
      return;
    }

    const error = createSseError(event);

    eventSource.removeAllEventListeners();
    eventSource.close();

    if (!isRetryableSseError(event)) {
      closeWithError(error);
      return;
    }

    isRecoveringConnection = true;
    shouldReconnectOnForeground = true;
    scheduleReconnectIfForeground();
  }

  function scheduleReconnectIfForeground() {
    if (didClose || !shouldReconnectOnForeground || appState !== 'active') {
      return;
    }

    if (reconnectTimer) {
      return;
    }

    scheduleReconnectingNotice();

    const delay = getReconnectDelay(reconnectAttempt);
    reconnectAttempt += 1;

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      shouldReconnectOnForeground = false;
      openConnection(useAuthStore.getState().accessToken ?? currentAccessToken);
    }, delay);
  }

  function clearReconnectTimer() {
    if (!reconnectTimer) {
      return;
    }

    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  function scheduleReconnectingNotice() {
    if (reconnectingNoticeTimer || appState !== 'active') {
      return;
    }

    reconnectingNoticeTimer = setTimeout(() => {
      reconnectingNoticeTimer = null;

      if (!didClose && isRecoveringConnection && appState === 'active') {
        handlers.onReconnecting?.();
      }
    }, SSE_RECONNECTING_NOTICE_DELAY_MS);
  }

  function clearReconnectingNoticeTimer() {
    if (!reconnectingNoticeTimer) {
      return;
    }

    clearTimeout(reconnectingNoticeTimer);
    reconnectingNoticeTimer = null;
  }

  function closeWithError(error: Error) {
    didClose = true;
    shouldReconnectOnForeground = false;
    clearReconnectTimer();
    clearReconnectingNoticeTimer();
    appStateSubscription.remove();
    handlers.onError?.(error);
  }

  function handleAppStateChange(nextAppState: AppStateStatus) {
    appState = nextAppState;

    if (didClose) {
      return;
    }

    if (appState !== 'active') {
      clearReconnectTimer();
      clearReconnectingNoticeTimer();
      return;
    }

    scheduleReconnectIfForeground();
    scheduleReconnectingNotice();
  }

  const appStateSubscription = AppState.addEventListener(
    'change',
    handleAppStateChange,
  );

  openConnection(currentAccessToken);

  return {
    close: () => {
      didClose = true;
      shouldReconnectOnForeground = false;
      clearReconnectTimer();
      clearReconnectingNoticeTimer();
      appStateSubscription.remove();
      currentEventSource?.removeAllEventListeners();
      currentEventSource?.close();
    },
    updateHandlers: (nextHandlers) => {
      handlers = {
        ...handlers,
        ...nextHandlers,
      };
    },
  };
}

function handleEventData<T>(
  event: EventSourceEvent<ChatSseEventName>,
  handler?: (data: T) => void,
  onError?: (error: Error) => void,
) {
  if (!handler || !event.data) {
    return;
  }

  try {
    handler(JSON.parse(event.data) as T);
  } catch {
    onError?.(new Error('Failed to parse SSE event data.'));
  }
}

function createSseError(event: EventSourceEvent<'error'>) {
  if (event.type === 'timeout') {
    return new Error('SSE connection timed out.');
  }

  return new Error(event.message || 'SSE connection error.');
}

function isUnauthorizedError(event: EventSourceEvent<'error'>) {
  return event.type === 'error' && event.xhrStatus === 401;
}

function isRetryableSseError(event: EventSourceEvent<'error'>) {
  if (event.type === 'timeout' || event.type === 'exception') {
    return true;
  }

  if (event.type !== 'error') {
    return false;
  }

  return event.xhrStatus === 0 || event.xhrStatus >= 500;
}

function getReconnectDelay(attempt: number) {
  return Math.min(
    SSE_RECONNECT_INITIAL_DELAY_MS * 2 ** attempt,
    SSE_RECONNECT_MAX_DELAY_MS,
  );
}

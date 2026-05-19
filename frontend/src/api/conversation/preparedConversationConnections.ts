import type { PreviewWebSocketClient } from './previewWebSocket';
import type { ConversationSubscription } from '../../types/conversation';

export type PreparedConversationConnections = {
  chatSessionId: string;
  profileId: number;
  previewClient?: PreviewWebSocketClient | null;
  sseSubscription?: ConversationSubscription | null;
};

let preparedConnections: PreparedConversationConnections | null = null;

export function setPreparedConversationConnections(
  nextConnections: PreparedConversationConnections,
) {
  if (
    preparedConnections &&
    (
      preparedConnections.profileId !== nextConnections.profileId ||
      preparedConnections.chatSessionId !== nextConnections.chatSessionId
    )
  ) {
    closePreparedConnections(preparedConnections);
  }

  preparedConnections = nextConnections;
}

export function consumePreparedConversationConnections({
  chatSessionId,
  profileId,
}: {
  chatSessionId: string;
  profileId: number;
}) {
  if (
    !preparedConnections ||
    preparedConnections.profileId !== profileId ||
    preparedConnections.chatSessionId !== chatSessionId
  ) {
    return null;
  }

  const consumedConnections = preparedConnections;
  preparedConnections = null;
  return consumedConnections;
}

export function clearPreparedConversationConnections({
  chatSessionId,
  profileId,
}: {
  chatSessionId?: string | null;
  profileId?: number | null;
} = {}) {
  if (!preparedConnections) {
    return;
  }

  if (
    profileId != null &&
    chatSessionId != null &&
    (
      preparedConnections.profileId !== profileId ||
      preparedConnections.chatSessionId !== chatSessionId
    )
  ) {
    return;
  }

  closePreparedConnections(preparedConnections);
  preparedConnections = null;
}

function closePreparedConnections(connections: PreparedConversationConnections) {
  connections.previewClient?.close();
  connections.sseSubscription?.close();
}

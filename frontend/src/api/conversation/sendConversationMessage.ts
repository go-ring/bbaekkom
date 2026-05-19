import { api, type ApiResponse } from '../api';
import type { SendConversationMessageParams } from '../../types/conversation';

type ReactNativeFormFile = {
  uri: string;
  name: string;
  type: string;
};

export async function sendConversationMessage({
  profileId,
  chatSessionId,
  audioUri,
  isInterrupted,
  smartThingsAvailable,
  sleepTime,
  accessToken,
}: SendConversationMessageParams): Promise<void> {
  const formData = new FormData();
  const normalizedUri = audioUri.startsWith('file://')
    ? audioUri
    : `file://${audioUri}`;

  formData.append('audio', {
    uri: normalizedUri,
    name: `conversation-${Date.now()}.wav`,
    type: 'audio/wav',
  } as ReactNativeFormFile);
  formData.append('isInterrupted', String(isInterrupted));
  formData.append('smartThingsAvailable', String(smartThingsAvailable === true));
  if (sleepTime) {
    formData.append('sleepTime', sleepTime);
  }

  await api.post<ApiResponse<null>>(
    `/profiles/${profileId}/chats/${chatSessionId}/messages`,
    formData,
    {
      accessToken: accessToken ?? undefined,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    },
  );
}

import type { CharacterDetail } from './character';
import type {
  SmartThingsConversationCommand,
  SmartThingsReadiness,
} from './smartthings';

export type ChatSseEventName = 'init' | 'conversation' | 'end';

export type ChatSseInitEvent = {
  status: 'CONNECTED' | string;
  chatSessionId?: string;
  character?: ConversationCharacterResource;
};

export type ChatSseEndEvent = {
  status: 'DISCONNECTED' | string;
};

export type ChatConversationMessage = {
  messageId: number;
  senderType: 'USER' | 'SYSTEM' | string;
  content: string;
  isInterrupted: boolean | null;
  createdAt: string;
};

export type ChatConversationTts = {
  contentType: string;
  encoding: string;
  sampleRateHertz: number;
  base64: string;
};

export type ChatConversationCompletedEvent = {
  type: 'AI_MESSAGE_COMPLETED';
  chatSessionId: string;
  user: ChatConversationMessage;
  system: ChatConversationMessage & {
    displayText: string;
    ttsText: string;
    emotion: string;
    animation: string;
    tts: ChatConversationTts | null;
    smartThingsCommands?: SmartThingsConversationCommand[];
  };
};

export type ChatConversationTransientEvent = {
  type: 'AI_MESSAGE_TRANSIENT';
  chatSessionId: string;
  user: null;
  system: {
    messageId: null;
    senderType: 'SYSTEM' | string;
    content: string;
    isInterrupted: boolean | null;
    createdAt: string;
    displayText: string;
    ttsText: string;
    emotion: string;
    animation: string;
    tts: ChatConversationTts | null;
    smartThingsCommands?: SmartThingsConversationCommand[];
  };
};

export type ChatConversationFailedEvent = {
  type: 'AI_MESSAGE_FAILED';
  chatSessionId: string;
  errorCode: string;
  message: string;
};

export type ChatConversationEvent =
  | ChatConversationCompletedEvent
  | ChatConversationTransientEvent
  | ChatConversationFailedEvent;

export type ConversationConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected'
  | 'error';

export type ConversationMessage = ChatConversationMessage & {
  displayText?: string;
  ttsText?: string;
  emotion?: string;
  animation?: string;
};

export type ConversationState = {
  profileId: number | null;
  chatSessionId: string | null;
  character: CharacterDetail | null;
  requestedTimerMinutes: number | null;
  sleepTime: string | null;
  startedAt: number | null;
  currentEmotion: string | null;
  smartThingsReadiness: SmartThingsReadiness | null;
  connectionStatus: ConversationConnectionStatus;
  messages: ConversationMessage[];
  errorMessage: string | null;
  addConversationPair: (
    user: ConversationMessage,
    system: ConversationMessage,
  ) => void;
  addConversationMessages: (messages: ConversationMessage[]) => void;
  clearChatSessionId: () => void;
  resetConversation: () => void;
  setConnectionStatus: (connectionStatus: ConversationConnectionStatus) => void;
  setConversation: (
    profileId: number,
    chatSessionId: string,
    character?: CharacterDetail | null,
    requestedTimerMinutes?: number | null,
    sleepTime?: string | null,
    startedAt?: number | null,
    smartThingsReadiness?: SmartThingsReadiness | null,
  ) => void;
  setConversationCharacter: (character: CharacterDetail | null) => void;
  setCurrentEmotion: (emotion: string | null) => void;
  setChatSessionId: (chatSessionId: string) => void;
  setErrorMessage: (errorMessage: string | null) => void;
};

export type ConversationCharacterResource = CharacterDetail & {
  baseImageUrl: string;
};

export type SubscribeConversationParams = {
  profileId: number;
  chatSessionId: string;
  accessToken?: string | null;
  onInit?: (data: ChatSseInitEvent) => void;
  onConversation?: (data: ChatConversationEvent) => void;
  onEnd?: (data: ChatSseEndEvent) => void;
  onError?: (error: Error) => void;
  onReconnected?: () => void;
  onReconnecting?: () => void;
};

export type ConversationSubscription = {
  close: () => void;
  updateHandlers?: (handlers: Partial<SubscribeConversationParams>) => void;
};

export type SendConversationMessageParams = {
  profileId: number;
  chatSessionId: string;
  audioUri: string;
  isInterrupted: boolean;
  smartThingsAvailable?: boolean;
  sleepTime?: string | null;
  accessToken?: string | null;
};

export type EndConversationParams = {
  profileId: number;
  chatSessionId: string;
  accessToken?: string | null;
};

export type EndConversationResponse = {
  chatSessionId: string;
  actualDurationSeconds: number;
  endedAt: string;
};

export type GetConversationMessagesParams = {
  profileId: number;
  chatSessionId: string;
  cursor?: number | null;
  size?: number;
  accessToken?: string | null;
};

export type ConversationMessagesPage = {
  chatSessionId: string;
  messages: ChatConversationMessage[];
  hasNext: boolean;
  nextCursor: number | null;
};

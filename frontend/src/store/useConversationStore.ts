import { create } from 'zustand';
import type { ConversationState } from '../types/conversation';

export const useConversationStore = create<ConversationState>(set => ({
  profileId: null,
  chatSessionId: null,
  character: null,
  requestedTimerMinutes: null,
  sleepTime: null,
  startedAt: null,
  currentEmotion: null,
  smartThingsReadiness: null,
  connectionStatus: 'idle',
  messages: [],
  errorMessage: null,
  addConversationPair: (user, system) =>
    set(state => ({
      messages: [...state.messages, user, system],
      errorMessage: null,
    })),
  addConversationMessages: messages =>
    set(state => ({
      messages: mergeMessages(state.messages, messages),
      errorMessage: null,
    })),
  clearChatSessionId: () =>
    set({
      chatSessionId: null,
      profileId: null,
      character: null,
      requestedTimerMinutes: null,
      sleepTime: null,
      startedAt: null,
      currentEmotion: null,
      smartThingsReadiness: null,
    }),
  resetConversation: () =>
    set({
      profileId: null,
      chatSessionId: null,
      character: null,
      requestedTimerMinutes: null,
      sleepTime: null,
      startedAt: null,
      currentEmotion: null,
      smartThingsReadiness: null,
      connectionStatus: 'idle',
      messages: [],
      errorMessage: null,
    }),
  setConnectionStatus: connectionStatus => set({ connectionStatus }),
  setConversation: (
    profileId,
    chatSessionId,
    character = null,
    requestedTimerMinutes = null,
    sleepTime = null,
    startedAt = Date.now(),
    smartThingsReadiness = null,
  ) =>
    set({
      profileId,
      chatSessionId,
      character,
      requestedTimerMinutes,
      sleepTime,
      startedAt,
      currentEmotion: character?.defaultEmotion ?? null,
      smartThingsReadiness,
      connectionStatus: 'idle',
      messages: [],
      errorMessage: null,
    }),
  setConversationCharacter: character =>
    set(state => ({
      character,
      currentEmotion: state.currentEmotion ?? character?.defaultEmotion ?? null,
    })),
  setCurrentEmotion: currentEmotion => set({ currentEmotion }),
  setChatSessionId: chatSessionId => set({ chatSessionId }),
  setErrorMessage: errorMessage => set({ errorMessage }),
}));

function mergeMessages(
  currentMessages: ConversationState['messages'],
  nextMessages: ConversationState['messages'],
) {
  const messageById = new Map<number, ConversationState['messages'][number]>();

  [...currentMessages, ...nextMessages].forEach(message => {
    messageById.set(message.messageId, message);
  });

  return Array.from(messageById.values()).sort(
    (left, right) => left.messageId - right.messageId,
  );
}

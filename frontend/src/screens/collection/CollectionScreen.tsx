import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createHiddenPrompt } from '../../api/character/createHiddenPrompt';
import { deleteCharacter } from '../../api/character/deleteCharacter';
import { deleteHiddenPrompt } from '../../api/character/deleteHiddenPrompt';
import { getCharacter } from '../../api/character/getCharacter';
import { getCharacters } from '../../api/character/getCharacters';
import { getHiddenPrompts } from '../../api/character/getHiddenPrompts';
import { updateCharacterName } from '../../api/character/updateCharacterName';
import { updateHiddenPrompt } from '../../api/character/updateHiddenPrompt';
import CharacterDeleteConfirmModal from '../../components/collection/CharacterDeleteConfirmModal';
import CharacterInventoryScreen from '../../components/collection/CharacterInventoryScreen';
import CharacterNameSetupModal from '../../components/collection/CharacterNameSetupModal';
import PinVerifyModal from '../../components/collection/PinVerifyModal';
import PlazaMainScreen from '../../components/collection/PlazaMainScreen';
import TimerModal from '../../components/collection/TimerModal';
import ConversationLoadingScreen from '../../components/conversation/ConversationLoadingScreen';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import { useVerifyPin } from '../../hooks/mypage/useVerifyPin';
import type {
  CharacterDetail,
  CharacterSummary,
  HiddenPrompt,
} from '../../types/character';
import type { ScreenName } from '../../types/navigation';
import {
  findSelectedCharacter,
  getCharacterDisplayName,
  getCharacterMinutes,
  hasCharacterName,
} from '../../utils/collection/characterDisplay';

const DEFAULT_TIMER_MINUTES = 15;
const HIDDEN_PROMPT_LIMIT = 10;
const HIDDEN_PROMPT_MAX_LENGTH = 300;
type CollectionViewMode = 'plaza' | 'inventory';
type ConversationStartRequest = {
  character: CharacterDetail;
  profileId: number;
  requestedTimerMinutes: number;
  sleepTime: string | null;
};

function CharacterCollectionScreen({
  navigate,
  onConversationLoadingChange,
}: {
  navigate: (screen: ScreenName) => void;
  onConversationLoadingChange?: (isLoading: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [viewMode, setViewMode] = useState<CollectionViewMode>('plaza');
  const [selectedCharacterId, setSelectedCharacterId] = useState<number | null>(
    null,
  );
  const [selectedCharacterSummary, setSelectedCharacterSummary] =
    useState<CharacterSummary | null>(null);
  const [isInventoryParentMode, setIsInventoryParentMode] = useState(false);
  const [isPinVerifyModalVisible, setIsPinVerifyModalVisible] = useState(false);
  const [isTimerModalVisible, setIsTimerModalVisible] = useState(false);
  const [isDeleteConfirmVisible, setIsDeleteConfirmVisible] = useState(false);
  const [isNameSetupModalVisible, setIsNameSetupModalVisible] = useState(false);
  const [pendingNameSetupCharacter, setPendingNameSetupCharacter] =
    useState<CharacterSummary | null>(null);
  const [isPromptEditorVisible, setIsPromptEditorVisible] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<HiddenPrompt | null>(null);
  const [pinErrorMessage, setPinErrorMessage] = useState('');
  const [promptDraft, setPromptDraft] = useState('');
  const [promptErrorMessage, setPromptErrorMessage] = useState('');
  const [promptActionErrorMessage, setPromptActionErrorMessage] = useState('');
  const [characterDeleteErrorMessage, setCharacterDeleteErrorMessage] =
    useState('');
  const [characterNameErrorMessage, setCharacterNameErrorMessage] =
    useState('');
  const [timerMinutes, setTimerMinutes] = useState(DEFAULT_TIMER_MINUTES);
  const [sleepTime, setSleepTime] = useState<string | null>(null);
  const [conversationStartRequest, setConversationStartRequest] =
    useState<ConversationStartRequest | null>(null);
  const deletedCharacterIdRef = useRef<number | null>(null);
  const selectedProfileQuery = useSelectedProfile();
  const selectedProfileId = selectedProfileQuery.selectedProfileId;
  const verifyPinMutation = useVerifyPin();
  const resetPinVerificationRef = useRef(verifyPinMutation.reset);

  useEffect(() => {
    resetPinVerificationRef.current = verifyPinMutation.reset;
  }, [verifyPinMutation.reset]);

  const closePinVerifyModal = useCallback(() => {
    resetPinVerificationRef.current();
    setPinErrorMessage('');
    setIsPinVerifyModalVisible(false);
  }, []);

  const closePromptEditor = useCallback(() => {
    setEditingPrompt(null);
    setPromptDraft('');
    setPromptErrorMessage('');
    setIsPromptEditorVisible(false);
  }, []);

  const charactersQuery = useQuery({
    queryKey: ['characters', selectedProfileId],
    queryFn: () => getCharacters({ profileId: selectedProfileId as number }),
    enabled: selectedProfileId !== null,
  });

  const selectedCharacterQuery = useQuery({
    queryKey: ['character', selectedProfileId, selectedCharacterId],
    queryFn: () =>
      getCharacter({
        profileId: selectedProfileId as number,
        characterId: selectedCharacterId as number,
      }),
    enabled: selectedProfileId !== null && selectedCharacterId !== null,
  });

  const hiddenPromptsQuery = useQuery({
    queryKey: ['hiddenPrompts', selectedCharacterId],
    queryFn: () =>
      getHiddenPrompts({ characterId: selectedCharacterId as number }),
    enabled: selectedCharacterId !== null && isInventoryParentMode,
  });

  const createHiddenPromptMutation = useMutation({
    mutationFn: createHiddenPrompt,
    onError: () => {
      setPromptErrorMessage('비밀 규칙을 저장하지 못했어요.');
    },
    onSuccess: (_, variables) => {
      closePromptEditor();
      setPromptActionErrorMessage('');
      queryClient.invalidateQueries({
        queryKey: ['hiddenPrompts', variables.characterId],
      });
    },
  });

  const updateHiddenPromptMutation = useMutation({
    mutationFn: updateHiddenPrompt,
    onError: () => {
      setPromptErrorMessage('비밀 규칙을 수정하지 못했어요.');
    },
    onSuccess: (_, variables) => {
      closePromptEditor();
      setPromptActionErrorMessage('');
      queryClient.invalidateQueries({
        queryKey: ['hiddenPrompts', variables.characterId],
      });
    },
  });

  const deleteHiddenPromptMutation = useMutation({
    mutationFn: deleteHiddenPrompt,
    onError: () => {
      setPromptActionErrorMessage('비밀 규칙을 삭제하지 못했어요.');
    },
    onSuccess: (_, variables) => {
      setPromptActionErrorMessage('');
      queryClient.invalidateQueries({
        queryKey: ['hiddenPrompts', variables.characterId],
      });
    },
  });

  const deleteCharacterMutation = useMutation({
    mutationFn: deleteCharacter,
    onError: () => {
      setCharacterDeleteErrorMessage(
        '캐릭터를 삭제하지 못했어요. 잠시 후 다시 시도해주세요.',
      );
    },
    onSuccess: async () => {
      deletedCharacterIdRef.current = selectedCharacterId;
      setCharacterDeleteErrorMessage('');
      setIsDeleteConfirmVisible(false);
      resetSelectedCharacter();
      await queryClient.invalidateQueries({
        queryKey: ['characters', selectedProfileId],
      });
    },
  });

  const updateCharacterNameMutation = useMutation({
    mutationFn: (characterName: string) => {
      const targetCharacterId =
        pendingNameSetupCharacter?.characterId ?? selectedCharacterId;

      if (!selectedProfileId || !targetCharacterId) {
        throw new Error('이름을 설정할 캐릭터 정보가 없습니다.');
      }

      return updateCharacterName({
        profileId: selectedProfileId,
        characterId: targetCharacterId,
        characterName,
      });
    },
    onError: () => {
      setCharacterNameErrorMessage(
        '캐릭터 이름을 저장하지 못했어요. 잠시 후 다시 시도해주세요.',
      );
    },
    onSuccess: async (_, characterName) => {
      const targetCharacter = pendingNameSetupCharacter;
      const nextSelectedCharacterId =
        targetCharacter?.characterId ?? selectedCharacterId;
      const nextTimerMinutes =
        targetCharacter !== null
          ? (getCharacterMinutes(targetCharacter) ?? DEFAULT_TIMER_MINUTES)
          : timerMinutes;

      setCharacterNameErrorMessage('');
      setIsNameSetupModalVisible(false);
      setPendingNameSetupCharacter(null);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['characters', selectedProfileId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['character', selectedProfileId, nextSelectedCharacterId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['recentCharacter', selectedProfileId],
        }),
      ]);

      if (nextSelectedCharacterId) {
        if (targetCharacter) {
          setSelectedCharacterSummary({
            ...targetCharacter,
            characterName,
          });
        }

        setSelectedCharacterId(nextSelectedCharacterId);
        setTimerMinutes(nextTimerMinutes);
      }
    },
  });

  const characters = useMemo(() => {
    return charactersQuery.data?.content ?? [];
  }, [charactersQuery.data]);

  const profileName = selectedProfileQuery.selectedProfile?.name ?? '아이';
  const selectedCharacterDetail =
    selectedCharacterQuery.data?.characterId === selectedCharacterId
      ? selectedCharacterQuery.data
      : undefined;
  const selectedCharacter =
    selectedCharacterDetail ??
    selectedCharacterSummary ??
    findSelectedCharacter(selectedCharacterId, characters);
  const nameSetupDefaultName =
    pendingNameSetupCharacter !== null
      ? pendingNameSetupCharacter.characterName
      : selectedCharacter?.characterName;
  const nameSetupObjectName =
    pendingNameSetupCharacter !== null
      ? pendingNameSetupCharacter.objectName
      : selectedCharacter?.objectName;

  useEffect(() => {
    if (
      !selectedCharacterQuery.data ||
      selectedCharacterQuery.data.characterId !== selectedCharacterId
    ) {
      return;
    }

    setTimerMinutes(
      selectedCharacterQuery.data.lastTimerMinutes ?? DEFAULT_TIMER_MINUTES,
    );
  }, [selectedCharacterId, selectedCharacterQuery.data]);

  useEffect(() => {
    if (
      viewMode !== 'inventory' ||
      selectedCharacterId !== null ||
      characters.length === 0
    ) {
      return;
    }

    const firstCharacter =
      characters.find(
        (character) => character.characterId !== deletedCharacterIdRef.current,
      ) ?? characters[0];

    if (deletedCharacterIdRef.current !== null) {
      deletedCharacterIdRef.current = null;
    }

    setSelectedCharacterSummary(firstCharacter);
    setSelectedCharacterId(firstCharacter.characterId);
    setTimerMinutes(
      getCharacterMinutes(firstCharacter) ?? DEFAULT_TIMER_MINUTES,
    );
  }, [characters, selectedCharacterId, viewMode]);

  const selectInventoryCharacter = (
    character: CharacterSummary,
    minutes?: number | null,
  ) => {
    if (selectedCharacterId === character.characterId) {
      if (!hasCharacterName(character)) {
        setCharacterNameErrorMessage('');
        setPendingNameSetupCharacter(character);
        setIsNameSetupModalVisible(true);
      }

      return true;
    }

    setSelectedCharacterSummary(character);
    setSelectedCharacterId(character.characterId);
    setIsInventoryParentMode(false);
    closePromptEditor();
    setTimerMinutes(minutes ?? DEFAULT_TIMER_MINUTES);

    if (!hasCharacterName(character)) {
      setCharacterNameErrorMessage('');
      setPendingNameSetupCharacter(character);
      setIsNameSetupModalVisible(true);
    }

    return true;
  };

  const resetSelectedCharacter = () => {
    setSelectedCharacterId(null);
    setSelectedCharacterSummary(null);
    setIsInventoryParentMode(false);
    closePinVerifyModal();
    closePromptEditor();
    setIsTimerModalVisible(false);
    setIsDeleteConfirmVisible(false);
    setIsNameSetupModalVisible(false);
    setPendingNameSetupCharacter(null);
    setCharacterDeleteErrorMessage('');
    setCharacterNameErrorMessage('');
    setPromptActionErrorMessage('');
  };

  const openInventory = () => {
    setIsInventoryParentMode(false);
    closePromptEditor();
    setPromptActionErrorMessage('');
    setViewMode('inventory');
  };

  useEffect(() => {
    setViewMode('plaza');
    setSelectedCharacterId(null);
    setSelectedCharacterSummary(null);
    setIsInventoryParentMode(false);
    setIsNameSetupModalVisible(false);
    setPendingNameSetupCharacter(null);
    closePinVerifyModal();
    closePromptEditor();
  }, [closePinVerifyModal, closePromptEditor, selectedProfileId]);

  useEffect(() => {
    if (!pinErrorMessage) {
      return;
    }

    const timeoutId = setTimeout(() => {
      setPinErrorMessage('');
    }, 1600);

    return () => clearTimeout(timeoutId);
  }, [pinErrorMessage]);

  const openParentMode = () => {
    if (!selectedCharacterId || !selectedCharacter) {
      return;
    }

    if (!hasCharacterName(selectedCharacter)) {
      setCharacterNameErrorMessage('');
      setPendingNameSetupCharacter(selectedCharacter);
      setIsNameSetupModalVisible(true);
      return;
    }

    resetPinVerificationRef.current();
    setPinErrorMessage('');
    setIsPinVerifyModalVisible(true);
  };

  const verifyParentPin = async (pinToVerify: string) => {
    if (pinToVerify.length !== 4) {
      setPinErrorMessage('PIN 4자리를 입력해주세요.');
      return;
    }

    try {
      await verifyPinMutation.mutateAsync({ pin: pinToVerify });
      closePinVerifyModal();
      setIsInventoryParentMode(true);
    } catch {
      setPinErrorMessage('PIN이 일치하지 않아요.');
    }
  };

  const openPromptEditor = (prompt: HiddenPrompt | null = null) => {
    setEditingPrompt(prompt);
    setPromptDraft(prompt?.prompt ?? '');
    setPromptErrorMessage('');
    setIsPromptEditorVisible(true);
  };

  const savePrompt = () => {
    const nextPrompt = promptDraft.trim();

    if (!selectedCharacterId) {
      return;
    }

    if (!nextPrompt) {
      setPromptErrorMessage('비밀 규칙을 입력해주세요.');
      return;
    }

    if (nextPrompt.length > HIDDEN_PROMPT_MAX_LENGTH) {
      setPromptErrorMessage('비밀 규칙은 300자까지 입력할 수 있어요.');
      return;
    }

    if (editingPrompt) {
      updateHiddenPromptMutation.mutate({
        characterId: selectedCharacterId,
        payload: { prompt: nextPrompt },
        promptId: editingPrompt.hiddenPromptId,
      });
      return;
    }

    createHiddenPromptMutation.mutate({
      characterId: selectedCharacterId,
      payload: { prompt: nextPrompt },
    });
  };

  const deletePrompt = (promptId: number) => {
    if (!selectedCharacterId) {
      return;
    }

    deleteHiddenPromptMutation.mutate({
      characterId: selectedCharacterId,
      promptId,
    });
  };

  const openDeleteConfirm = () => {
    setCharacterDeleteErrorMessage('');
    setIsDeleteConfirmVisible(true);
  };

  const closeDeleteConfirm = () => {
    if (deleteCharacterMutation.isPending) {
      return;
    }

    setCharacterDeleteErrorMessage('');
    setIsDeleteConfirmVisible(false);
  };

  const confirmDeleteCharacter = () => {
    if (!selectedProfileId || !selectedCharacterId) {
      return;
    }

    deleteCharacterMutation.mutate({
      profileId: selectedProfileId,
      characterId: selectedCharacterId,
    });
  };

  const startConversationFromInventory = () => {
    if (!selectedProfileId || !selectedCharacter) {
      return;
    }

    if (!hasCharacterName(selectedCharacter)) {
      setCharacterNameErrorMessage('');
      setPendingNameSetupCharacter(selectedCharacter);
      setIsNameSetupModalVisible(true);
      return;
    }

    if (!selectedCharacterQuery.data) {
      return;
    }

    setConversationStartRequest({
      character: selectedCharacterQuery.data,
      profileId: selectedProfileId,
      requestedTimerMinutes: timerMinutes,
      sleepTime,
    });
  };

  const completeConversationStart = () => {
    resetSelectedCharacter();
    setConversationStartRequest(null);
    navigate('Conversation');
  };

  useEffect(() => {
    onConversationLoadingChange?.(Boolean(conversationStartRequest));

    return () => onConversationLoadingChange?.(false);
  }, [conversationStartRequest, onConversationLoadingChange]);

  if (conversationStartRequest) {
    return (
      <ConversationLoadingScreen
        character={conversationStartRequest.character}
        onCancel={() => setConversationStartRequest(null)}
        onReady={completeConversationStart}
        profileId={conversationStartRequest.profileId}
        requestedTimerMinutes={conversationStartRequest.requestedTimerMinutes}
        sleepTime={conversationStartRequest.sleepTime}
      />
    );
  }

  return (
    <View className="flex-1 bg-background-base">
      {viewMode === 'plaza' ? (
        <PlazaMainScreen
          characters={characters}
          isError={selectedProfileQuery.isError || charactersQuery.isError}
          isLoading={
            selectedProfileQuery.isLoading || charactersQuery.isLoading
          }
          onInventoryPress={openInventory}
        />
      ) : (
        <CharacterInventoryScreen
          characters={characters}
          editingPrompt={editingPrompt}
          hiddenPromptLimit={HIDDEN_PROMPT_LIMIT}
          hiddenPromptMaxLength={HIDDEN_PROMPT_MAX_LENGTH}
          isCharactersError={charactersQuery.isError}
          isCharactersLoading={charactersQuery.isLoading}
          isProfileError={selectedProfileQuery.isError}
          isProfileLoading={selectedProfileQuery.isLoading}
          onBackToPlaza={() => setViewMode('plaza')}
          onCharacterPress={(character, minutes) =>
            selectInventoryCharacter(character, minutes)
          }
          isDetailLoading={selectedCharacterQuery.isLoading}
          isHiddenPromptActionPending={deleteHiddenPromptMutation.isPending}
          isHiddenPromptEditorVisible={isPromptEditorVisible}
          isHiddenPromptSaving={
            createHiddenPromptMutation.isPending ||
            updateHiddenPromptMutation.isPending
          }
          isParentMode={isInventoryParentMode}
          isStartingConversation={conversationStartRequest !== null}
          onBackToCharacterPress={() => {
            setIsInventoryParentMode(false);
            closePromptEditor();
          }}
          onCancelPromptEdit={closePromptEditor}
          onChangePromptDraft={setPromptDraft}
          onDeleteCharacterPress={openDeleteConfirm}
          onDeletePrompt={deletePrompt}
          onEditPrompt={openPromptEditor}
          onNewPromptPress={() => openPromptEditor()}
          onParentModePress={openParentMode}
          onSavePrompt={savePrompt}
          onStartConversationPress={startConversationFromInventory}
          onTimerPress={() => setIsTimerModalVisible(true)}
          profileName={profileName}
          promptActionErrorMessage={promptActionErrorMessage}
          promptDraft={promptDraft}
          promptErrorMessage={promptErrorMessage}
          prompts={hiddenPromptsQuery.data?.prompts ?? []}
          promptsError={hiddenPromptsQuery.isError}
          promptsLoading={hiddenPromptsQuery.isLoading}
          selectedCharacter={selectedCharacter}
          selectedCharacterId={selectedCharacterId}
          selectedProfileId={selectedProfileId}
          timerMinutes={timerMinutes}
        />
      )}

      <CharacterDeleteConfirmModal
        characterName={
          selectedCharacter ? getCharacterDisplayName(selectedCharacter) : null
        }
        errorMessage={characterDeleteErrorMessage}
        isDeleting={deleteCharacterMutation.isPending}
        onClose={closeDeleteConfirm}
        onConfirm={confirmDeleteCharacter}
        visible={isDeleteConfirmVisible}
      />
      <CharacterNameSetupModal
        defaultName={nameSetupDefaultName}
        errorMessage={characterNameErrorMessage}
        isSaving={updateCharacterNameMutation.isPending}
        objectName={nameSetupObjectName}
        onClose={() => {
          if (updateCharacterNameMutation.isPending) {
            return;
          }

          setCharacterNameErrorMessage('');
          setPendingNameSetupCharacter(null);
          setIsNameSetupModalVisible(false);
        }}
        onSubmit={(name) => updateCharacterNameMutation.mutate(name)}
        visible={isNameSetupModalVisible}
      />
      <PinVerifyModal
        errorMessage={pinErrorMessage}
        isVerifying={verifyPinMutation.isPending}
        onClearError={() => setPinErrorMessage('')}
        onClose={closePinVerifyModal}
        onSubmit={verifyParentPin}
        visible={isPinVerifyModalVisible}
      />
      <TimerModal
        minutes={timerMinutes}
        onChangeMinutes={setTimerMinutes}
        onChangeSleepTime={setSleepTime}
        onClose={() => setIsTimerModalVisible(false)}
        sleepTime={sleepTime}
        visible={isTimerModalVisible}
      />
    </View>
  );
}

export default CharacterCollectionScreen;

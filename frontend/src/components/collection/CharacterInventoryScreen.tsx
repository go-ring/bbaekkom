import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import type {
  CharacterDetail,
  HiddenPrompt,
  CharacterSummary,
} from '../../types/character';
import CharacterInventoryDetailPanel from './CharacterInventoryDetailPanel';
import CharacterInventoryRail from './CharacterInventoryRail';
import CharacterLoadingState from './CharacterLoadingState';
import CharacterStateCard from './CharacterStateCard';
import CollectionViewToggle from './CollectionViewToggle';
import EmptyCharacterState from './EmptyCharacterState';
import { getCharacterMinutes } from '../../utils/collection/characterDisplay';

const DETAIL_CARD_GAP = 12;
const DETAIL_CARD_SIDE_PEEK = 28;
const DETAIL_SECTION_TOP_PADDING = 32;
const DETAIL_RAIL_FALLBACK_HEIGHT = 128;
const DETAIL_RAIL_GAP = 12;
const SCREEN_HORIZONTAL_PADDING = 40;

function CharacterInventoryScreen({
  characters,
  editingPrompt,
  hiddenPromptLimit,
  hiddenPromptMaxLength,
  isCharactersError,
  isCharactersLoading,
  isDetailLoading,
  isHiddenPromptActionPending,
  isHiddenPromptEditorVisible,
  isHiddenPromptSaving,
  isProfileError,
  isProfileLoading,
  isParentMode,
  isStartingConversation,
  onBackToPlaza,
  onBackToCharacterPress,
  onCancelPromptEdit,
  onChangePromptDraft,
  onCharacterPress,
  onDeletePrompt,
  onDeleteCharacterPress,
  onEditPrompt,
  onNewPromptPress,
  onParentModePress,
  onSavePrompt,
  onStartConversationPress,
  onTimerPress,
  profileName,
  promptActionErrorMessage,
  promptDraft,
  promptErrorMessage,
  prompts,
  promptsError,
  promptsLoading,
  selectedCharacter,
  selectedCharacterId,
  selectedProfileId,
  timerMinutes,
}: {
  characters: CharacterSummary[];
  editingPrompt: HiddenPrompt | null;
  hiddenPromptLimit: number;
  hiddenPromptMaxLength: number;
  isCharactersError: boolean;
  isCharactersLoading: boolean;
  isDetailLoading: boolean;
  isHiddenPromptActionPending: boolean;
  isHiddenPromptEditorVisible: boolean;
  isHiddenPromptSaving: boolean;
  isProfileError: boolean;
  isProfileLoading: boolean;
  isParentMode: boolean;
  isStartingConversation: boolean;
  onBackToPlaza: () => void;
  onBackToCharacterPress: () => void;
  onCancelPromptEdit: () => void;
  onChangePromptDraft: (draft: string) => void;
  onCharacterPress: (
    character: CharacterSummary,
    minutes?: number | null,
  ) => boolean;
  onDeletePrompt: (promptId: number) => void;
  onDeleteCharacterPress: () => void;
  onEditPrompt: (prompt: HiddenPrompt) => void;
  onNewPromptPress: () => void;
  onParentModePress: () => void;
  onSavePrompt: () => void;
  onStartConversationPress: () => void;
  onTimerPress: () => void;
  profileName: string;
  promptActionErrorMessage: string;
  promptDraft: string;
  promptErrorMessage: string;
  prompts: HiddenPrompt[];
  promptsError: boolean;
  promptsLoading: boolean;
  selectedCharacter?: CharacterDetail | CharacterSummary;
  selectedCharacterId: number | null;
  selectedProfileId: number | null;
  timerMinutes: number;
}) {
  const hasCharacters = characters.length > 0;
  const detailCarouselRef = useRef<ScrollView>(null);
  const detailCarouselOffsetRef = useRef(0);
  const isSyncingDetailCarouselRef = useRef(false);
  const isDetailCarouselInteractingRef = useRef(false);
  const pendingRailSelectionRef = useRef<{
    character: CharacterSummary;
    minutes?: number | null;
  } | null>(null);
  const [highlightedCharacterId, setHighlightedCharacterId] = useState<
    number | null
  >(selectedCharacterId);
  const highlightedCharacterIdRef = useRef<number | null>(selectedCharacterId);
  const [inventoryContentHeight, setInventoryContentHeight] = useState(0);
  const [inventoryRailHeight, setInventoryRailHeight] = useState(
    DETAIL_RAIL_FALLBACK_HEIGHT,
  );
  const { width } = useWindowDimensions();
  const detailCarouselWidth = Math.max(width - SCREEN_HORIZONTAL_PADDING, 1);
  const detailCardWidth = Math.max(
    detailCarouselWidth - DETAIL_CARD_SIDE_PEEK,
    260,
  );
  const detailSnapInterval = detailCardWidth + DETAIL_CARD_GAP;
  const detailCarouselSidePadding = Math.max(
    0,
    (detailCarouselWidth - detailCardWidth) / 2,
  );
  const detailPanelMaxHeight =
    inventoryContentHeight > 0
      ? Math.max(
          260,
          inventoryContentHeight -
            inventoryRailHeight -
            DETAIL_SECTION_TOP_PADDING -
            DETAIL_RAIL_GAP,
        )
      : undefined;
  const selectedCharacterIndex = selectedCharacterId
    ? characters.findIndex(
        (character) => character.characterId === selectedCharacterId,
      )
    : 0;
  const highlightedCharacterIndex = highlightedCharacterId
    ? characters.findIndex(
        (character) => character.characterId === highlightedCharacterId,
      )
    : -1;
  const activeCharacterIndex =
    highlightedCharacterIndex >= 0
      ? highlightedCharacterIndex
      : selectedCharacterIndex >= 0
        ? selectedCharacterIndex
        : 0;

  const scrollDetailCarouselToIndex = useCallback(
    (index: number, animated = true) => {
      detailCarouselRef.current?.scrollTo({
        animated,
        x: index * detailSnapInterval,
      });
    },
    [detailSnapInterval],
  );

  function selectCharacterAt(index: number) {
    const nextCharacter = characters[index];

    if (!nextCharacter || nextCharacter.characterId === selectedCharacterId) {
      return true;
    }

    return onCharacterPress(nextCharacter, getCharacterMinutes(nextCharacter));
  }

  function selectPendingRailCharacter() {
    const pendingSelection = pendingRailSelectionRef.current;

    if (!pendingSelection) {
      return;
    }

    pendingRailSelectionRef.current = null;
    onCharacterPress(pendingSelection.character, pendingSelection.minutes);
  }

  function handleRailCharacterPress(
    character: CharacterSummary,
    minutes?: number | null,
  ) {
    if (character.characterId === selectedCharacterId) {
      onCharacterPress(character, minutes);
      return;
    }

    const nextIndex = characters.findIndex(
      (item) => item.characterId === character.characterId,
    );

    if (nextIndex < 0) {
      return;
    }

    pendingRailSelectionRef.current = { character, minutes };
    setHighlightedCharacterId(character.characterId);
    isSyncingDetailCarouselRef.current = true;
    scrollDetailCarouselToIndex(nextIndex);
  }

  function getDetailIndexFromOffset(offsetX: number) {
    return Math.min(
      characters.length - 1,
      Math.max(0, Math.round(offsetX / detailSnapInterval)),
    );
  }

  function updateHighlightedCharacter(offsetX: number) {
    const nextCharacter = characters[getDetailIndexFromOffset(offsetX)];

    if (!nextCharacter) {
      return;
    }

    if (highlightedCharacterIdRef.current === nextCharacter.characterId) {
      return;
    }

    highlightedCharacterIdRef.current = nextCharacter.characterId;
    setHighlightedCharacterId(nextCharacter.characterId);
  }

  function syncDetailCarouselToSelectedCharacter() {
    const targetCharacterId =
      selectedCharacterId ?? characters[0]?.characterId ?? null;

    pendingRailSelectionRef.current = null;
    isSyncingDetailCarouselRef.current = true;
    highlightedCharacterIdRef.current = targetCharacterId;
    setHighlightedCharacterId(targetCharacterId);

    if (selectedCharacterIndex < 0) {
      return;
    }

    scrollDetailCarouselToIndex(selectedCharacterIndex);
  }

  useEffect(() => {
    if (selectedCharacterId) {
      highlightedCharacterIdRef.current = selectedCharacterId;
      setHighlightedCharacterId(selectedCharacterId);
      return;
    }

    const fallbackCharacterId = characters[0]?.characterId ?? null;
    highlightedCharacterIdRef.current = fallbackCharacterId;
    setHighlightedCharacterId(fallbackCharacterId);
  }, [characters, selectedCharacterId]);

  useEffect(() => {
    if (
      !hasCharacters ||
      isDetailCarouselInteractingRef.current ||
      pendingRailSelectionRef.current
    ) {
      return;
    }

    const nextIndex = selectedCharacterIndex >= 0 ? selectedCharacterIndex : 0;
    const nextOffset = nextIndex * detailSnapInterval;

    if (Math.abs(detailCarouselOffsetRef.current - nextOffset) < 1) {
      return;
    }

    isSyncingDetailCarouselRef.current = true;
    scrollDetailCarouselToIndex(nextIndex);
  }, [
    detailSnapInterval,
    hasCharacters,
    scrollDetailCarouselToIndex,
    selectedCharacterIndex,
  ]);

  function handleDetailCarouselMomentumEnd(offsetX: number) {
    if (isSyncingDetailCarouselRef.current) {
      isSyncingDetailCarouselRef.current = false;
      detailCarouselOffsetRef.current = offsetX;
      isDetailCarouselInteractingRef.current = false;
      selectPendingRailCharacter();
      return;
    }

    const nextIndex = getDetailIndexFromOffset(offsetX);
    detailCarouselOffsetRef.current = nextIndex * detailSnapInterval;
    isDetailCarouselInteractingRef.current = false;
    updateHighlightedCharacter(detailCarouselOffsetRef.current);

    if (nextIndex !== selectedCharacterIndex) {
      const isSelected = selectCharacterAt(nextIndex);

      if (!isSelected) {
        syncDetailCarouselToSelectedCharacter();
      }
    }
  }

  return (
    <View className="flex-1 bg-background-base px-5 pb-2 pt-12">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-3">
          <Text className="font-cafe text-xl text-black" numberOfLines={1}>
            {profileName}의 친구들
          </Text>
        </View>
        <CollectionViewToggle
          activeView="inventory"
          onInventoryPress={() => {}}
          onPlazaPress={onBackToPlaza}
        />
      </View>

      <View className="mt-3 flex-1">
        {isProfileLoading ? (
          <CharacterStateCard
            description="아이 프로필을 확인하고 있어요."
            title="프로필 정보를 불러오는 중이에요"
          />
        ) : isProfileError ? (
          <CharacterStateCard
            description="잠시 뒤 다시 시도해 주세요."
            title="프로필을 불러오지 못했어요."
            tone="error"
          />
        ) : !selectedProfileId ? (
          <CharacterStateCard
            description="아이 프로필을 먼저 선택하면 친구들을 확인할 수 있어요."
            title="선택된 프로필이 없어요."
            tone="error"
          />
        ) : isCharactersError ? (
          <CharacterStateCard
            description="잠시 뒤 다시 시도해 주세요."
            title="캐릭터를 불러오지 못했어요."
            tone="error"
          />
        ) : isCharactersLoading ? (
          <CharacterLoadingState />
        ) : hasCharacters ? (
          <View
            className="flex-1 justify-between pt-8"
            onLayout={(event) => {
              const nextHeight = event.nativeEvent.layout.height;

              setInventoryContentHeight((currentHeight) =>
                Math.abs(currentHeight - nextHeight) < 1
                  ? currentHeight
                  : nextHeight,
              );
            }}
          >
            <ScrollView
              ref={detailCarouselRef}
              horizontal
              contentContainerStyle={[
                styles.detailCarouselContent,
                {
                  gap: DETAIL_CARD_GAP,
                  paddingHorizontal: detailCarouselSidePadding,
                },
              ]}
              decelerationRate="fast"
              directionalLockEnabled
              disableIntervalMomentum
              scrollEnabled={!isParentMode}
              showsHorizontalScrollIndicator={false}
              snapToInterval={detailSnapInterval}
              snapToStart
              scrollEventThrottle={16}
              onScroll={(event) => {
                const offsetX = event.nativeEvent.contentOffset.x;
                detailCarouselOffsetRef.current = offsetX;

                if (isSyncingDetailCarouselRef.current) {
                  return;
                }

                updateHighlightedCharacter(offsetX);
              }}
              onScrollBeginDrag={() => {
                isDetailCarouselInteractingRef.current = true;
                isSyncingDetailCarouselRef.current = false;
              }}
              onMomentumScrollBegin={() => {
                isDetailCarouselInteractingRef.current = true;
              }}
              onMomentumScrollEnd={(event) =>
                handleDetailCarouselMomentumEnd(
                  event.nativeEvent.contentOffset.x,
                )
              }
              onScrollEndDrag={(event) => {
                if (event.nativeEvent.velocity?.x === 0) {
                  handleDetailCarouselMomentumEnd(
                    event.nativeEvent.contentOffset.x,
                  );
                }
              }}
            >
              {characters.map((character, index) => {
                const isActive = index === activeCharacterIndex;
                const isSelected =
                  character.characterId === selectedCharacterId;
                const panelCharacter =
                  isSelected && selectedCharacter
                    ? selectedCharacter
                    : character;
                const panelTimerMinutes = isSelected
                  ? timerMinutes
                  : (getCharacterMinutes(character) ?? 15);

                return (
                  <CharacterInventoryDetailPanel
                    key={character.characterId}
                    character={panelCharacter}
                    editingPrompt={isActive ? editingPrompt : null}
                    hiddenPromptLimit={hiddenPromptLimit}
                    hiddenPromptMaxLength={hiddenPromptMaxLength}
                    isParentMode={isActive && isSelected && isParentMode}
                    isLoading={isActive && isSelected && isDetailLoading}
                    isHiddenPromptActionPending={
                      isActive && isHiddenPromptActionPending
                    }
                    isHiddenPromptEditorVisible={
                      isActive && isHiddenPromptEditorVisible
                    }
                    isHiddenPromptSaving={isActive && isHiddenPromptSaving}
                    isInteractive={isActive && (!isParentMode || isSelected)}
                    isStartingConversation={isActive && isStartingConversation}
                    onBackToCharacterPress={onBackToCharacterPress}
                    onCancelPromptEdit={onCancelPromptEdit}
                    onChangePromptDraft={onChangePromptDraft}
                    onDeleteCharacterPress={onDeleteCharacterPress}
                    onDeletePrompt={onDeletePrompt}
                    onEditPrompt={onEditPrompt}
                    onNewPromptPress={onNewPromptPress}
                    onParentModePress={onParentModePress}
                    onSavePrompt={onSavePrompt}
                    onStartConversationPress={onStartConversationPress}
                    onTimerPress={onTimerPress}
                    maxPanelHeight={detailPanelMaxHeight}
                    panelWidth={detailCardWidth}
                    promptActionErrorMessage={
                      isActive ? promptActionErrorMessage : ''
                    }
                    promptDraft={isActive ? promptDraft : ''}
                    promptErrorMessage={isActive ? promptErrorMessage : ''}
                    prompts={isActive ? prompts : []}
                    promptsError={isActive && promptsError}
                    promptsLoading={isActive && promptsLoading}
                    timerMinutes={panelTimerMinutes}
                  />
                );
              })}
            </ScrollView>

            <View
              onLayout={(event) => {
                const nextHeight = event.nativeEvent.layout.height;

                setInventoryRailHeight((currentHeight) =>
                  Math.abs(currentHeight - nextHeight) < 1
                    ? currentHeight
                    : nextHeight,
                );
              }}
            >
              <CharacterInventoryRail
                characters={characters}
                highlightedCharacterId={highlightedCharacterId}
                onCharacterPress={handleRailCharacterPress}
                scrollTargetCharacterId={highlightedCharacterId}
              />
            </View>
          </View>
        ) : (
          <EmptyCharacterState />
        )}
      </View>
    </View>
  );
}

export default CharacterInventoryScreen;

const styles = StyleSheet.create({
  detailCarouselContent: {
    paddingBottom: 4,
  },
});

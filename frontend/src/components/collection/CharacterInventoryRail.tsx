import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CharacterSummary } from '../../types/character';
import {
  getCharacterDisplayImageUrl,
  getCharacterDisplayName,
  getCharacterMinutes,
} from '../../utils/collection/characterDisplay';
import CharacterArtwork from './CharacterArtwork';

const RAIL_CARD_SIZE = 92;
const RAIL_CARD_GAP = 10;

function CharacterInventoryRail({
  characters,
  highlightedCharacterId,
  onCharacterPress,
  scrollTargetCharacterId,
}: {
  characters: CharacterSummary[];
  highlightedCharacterId: number | null;
  onCharacterPress: (
    character: CharacterSummary,
    minutes?: number | null,
  ) => void;
  scrollTargetCharacterId: number | null;
}) {
  const railRef = useRef<ScrollView>(null);
  const isRailInteractingRef = useRef(false);
  const pendingScrollTargetIndexRef = useRef<number | null>(null);

  useEffect(() => {
    if (!scrollTargetCharacterId) {
      return;
    }

    const selectedIndex = characters.findIndex(
      (character) => character.characterId === scrollTargetCharacterId,
    );

    if (selectedIndex < 0) {
      return;
    }

    if (isRailInteractingRef.current) {
      pendingScrollTargetIndexRef.current = selectedIndex;
      return;
    }

    scrollToIndex(selectedIndex);
  }, [characters, scrollTargetCharacterId]);

  function scrollToIndex(index: number) {
    railRef.current?.scrollTo({
      animated: true,
      x: Math.max(0, index * (RAIL_CARD_SIZE + RAIL_CARD_GAP) - 24),
    });
  }

  function scrollToPendingTarget() {
    const pendingIndex = pendingScrollTargetIndexRef.current;

    if (pendingIndex === null) {
      return;
    }

    pendingScrollTargetIndexRef.current = null;
    scrollToIndex(pendingIndex);
  }

  return (
    <View className="mt-2">
      <View className="mb-1 flex-row items-center justify-between px-1">
        <Text className="font-cafe text-xs text-black/45">전체 친구</Text>
        <Text className="font-cafe text-xs text-black/55">
          {characters.length}명
        </Text>
      </View>
      <ScrollView
        ref={railRef}
        contentContainerStyle={styles.railContent}
        horizontal
        onMomentumScrollEnd={() => {
          isRailInteractingRef.current = false;
          scrollToPendingTarget();
        }}
        onScrollBeginDrag={() => {
          isRailInteractingRef.current = true;
        }}
        onScrollEndDrag={(event) => {
          if (event.nativeEvent.velocity?.x === 0) {
            isRailInteractingRef.current = false;
            scrollToPendingTarget();
          }
        }}
        showsHorizontalScrollIndicator={false}
        style={styles.rail}
      >
        {characters.map((character, index) => (
          <InventoryRailCard
            key={character.characterId}
            character={character}
            isSelected={character.characterId === highlightedCharacterId}
            onPress={() => {
              scrollToIndex(index);
              onCharacterPress(character, getCharacterMinutes(character));
            }}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function InventoryRailCard({
  character,
  isSelected,
  onPress,
}: {
  character: CharacterSummary;
  isSelected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      className={`items-center justify-center rounded-2xl border bg-white p-2 shadow-sm ${
        isSelected ? 'border-2 border-primary bg-primary/10' : 'border-black/5'
      }`}
      style={styles.railCard}
      onPress={onPress}
    >
      <View className="items-center justify-center">
        <CharacterArtwork
          imageUrl={getCharacterDisplayImageUrl(character)}
          sizeClassName="h-14 w-14"
        />
      </View>
      <Text
        className="mt-1.5 w-full text-center font-cafe text-[11px] text-black"
        numberOfLines={1}
      >
        {getCharacterDisplayName(character)}
      </Text>
    </Pressable>
  );
}

export default CharacterInventoryRail;

const styles = StyleSheet.create({
  rail: {
    height: 104,
    maxHeight: 104,
  },
  railCard: {
    height: RAIL_CARD_SIZE,
    marginRight: RAIL_CARD_GAP,
    width: RAIL_CARD_SIZE,
  },
  railContent: {
    paddingBottom: 4,
  },
});

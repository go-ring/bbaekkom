import { useEffect, useMemo, useState } from 'react';
import {
  ImageBackground,
  Pressable,
  View,
  useWindowDimensions,
} from 'react-native';

import { usePlazaCrowdController } from '../../hooks/collection/usePlazaCrowdController';

import LoadingIndicator from '../common/LoadingIndicator';
import { usePlazaSpeechBubbleCycle } from '../../hooks/collection/usePlazaSpeechBubbleCycle';
import type { CharacterSummary } from '../../types/character';
import CharacterStateCard from './CharacterStateCard';
import CollectionViewToggle from './CollectionViewToggle';
import PlazaCharacterSprite, {
  type PlazaCharacterLayout,
} from './PlazaCharacterSprite';

const plazaBackground = require('../../assets/images/webp/collection/backgound.webp');
const MAX_PLAZA_CHARACTER_COUNT = 8;
const CHARACTER_REVEAL_INTERVAL_MS = 500;

function PlazaMainScreen({
  characters,
  isError,
  isLoading,
  onInventoryPress,
}: {
  characters: CharacterSummary[];
  isError: boolean;
  isLoading: boolean;
  onInventoryPress: () => void;
}) {
  const { height, width } = useWindowDimensions();
  const plazaCharacters = useMemo(
    () => characters.slice(0, MAX_PLAZA_CHARACTER_COUNT),
    [characters],
  );
  const [visibleCharacterCount, setVisibleCharacterCount] = useState(0);
  const [isBackgroundLoaded, setIsBackgroundLoaded] = useState(false);
  const visiblePlazaCharacters = useMemo(
    () => plazaCharacters.slice(0, visibleCharacterCount),
    [plazaCharacters, visibleCharacterCount],
  );
  const visibleCharacterIds = useMemo(
    () => visiblePlazaCharacters.map((character) => character.characterId),
    [visiblePlazaCharacters],
  );
  const layouts = useMemo(
    () => createPlazaCharacterLayouts(width, height),
    [height, width],
  );
  const {
    characterPositions,
    handleCharacterDrop,
    handlePlazaPress,
    motionTargets,
  } = usePlazaCrowdController({
    characterIds: visibleCharacterIds,
    layouts,
  });
  const activeBubble = usePlazaSpeechBubbleCycle(visibleCharacterIds);

  useEffect(() => {
    if (isLoading || isError || plazaCharacters.length === 0) {
      setVisibleCharacterCount(0);
      return;
    }

    setVisibleCharacterCount(1);
    const intervalId = setInterval(() => {
      setVisibleCharacterCount((count) => {
        if (count >= plazaCharacters.length) {
          clearInterval(intervalId);
          return count;
        }

        return count + 1;
      });
    }, CHARACTER_REVEAL_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [isError, isLoading, plazaCharacters]);

  return (
    <ImageBackground
      className="flex-1"
      onLoadEnd={() => setIsBackgroundLoaded(true)}
      onLoadStart={() => setIsBackgroundLoaded(false)}
      resizeMode="cover"
      source={plazaBackground}
    >
      {!isBackgroundLoaded && !isLoading ? (
        <LoadingIndicator
          className="absolute inset-0 bg-background-base"
          label="광장 화면을 불러오는 중이에요."
        />
      ) : null}
      <View className="flex-1 px-6 pt-12">
        <Pressable
          accessible={false}
          className="absolute inset-0"
          onPress={(event) => {
            const { locationX, locationY } = event.nativeEvent;

            handlePlazaPress(locationX, locationY);
          }}
        />
        <View className="items-end">
          <CollectionViewToggle
            activeView="plaza"
            onInventoryPress={onInventoryPress}
            onPlazaPress={() => {}}
          />
        </View>
        {isLoading ? (
          <LoadingIndicator
            className="mt-44"
            label="광장 친구들을 불러오는 중이에요."
          />
        ) : isError ? (
          <View className="mt-44">
            <CharacterStateCard
              description="잠시 후 다시 시도해주세요."
              title="친구들을 불러오지 못했어요"
              tone="error"
            />
          </View>
        ) : visiblePlazaCharacters.length > 0 ? (
          visiblePlazaCharacters.map((character, index) => (
            <PlazaCharacterSprite
              key={character.characterId}
              character={character}
              currentPosition={
                characterPositions[character.characterId] ?? {
                  x: layouts[index].centerX,
                  y: layouts[index].centerY,
                }
              }
              layout={layouts[index]}
              motionTarget={motionTargets[character.characterId] ?? null}
              onDragEnd={(point) =>
                handleCharacterDrop(character.characterId, point)
              }
              speechBubbleMessage={
                activeBubble?.characterId === character.characterId
                  ? activeBubble.message
                  : null
              }
            />
          ))
        ) : null}
      </View>
    </ImageBackground>
  );
}

function createPlazaCharacterLayouts(width: number, height: number) {
  const plazaTop = height * 0.49;
  const plazaBottom = height * 0.76;
  const plazaHeight = plazaBottom - plazaTop;
  const spriteSize = clamp(width * 0.28, 96, 112);
  const maxLeft = Math.max(0, width - spriteSize);
  const points = [
    { x: 0.5, y: 0.9 },
    { x: 0.86, y: 0.76 },
    { x: 0.12, y: 0.62 },
    { x: 0.64, y: 0.5 },
    { x: 0.38, y: 0.38 },
    { x: 0.78, y: 0.24 },
    { x: 0.22, y: 0.16 },
    { x: 0.5, y: 0.02 },
  ];

  return points.map((point) => {
    const depth = point.y;
    const top = plazaTop + plazaHeight * point.y - spriteSize * 0.5;
    const left = Math.min(
      maxLeft,
      Math.max(0, width * point.x - spriteSize * 0.5),
    );
    const centerX = left + spriteSize * 0.5;
    const centerY = top + spriteSize * 0.5;
    const minCenterX = spriteSize * 0.5;
    const maxCenterX = width - spriteSize * 0.5;
    const minCenterY = plazaTop;
    const maxCenterY = plazaBottom;

    return {
      bubbleAlign: getBubbleAlign(centerX, width),
      bounds: {
        maxX: maxCenterX - centerX,
        maxY: maxCenterY - centerY,
        minX: minCenterX - centerX,
        minY: minCenterY - centerY,
      },
      centerX,
      centerY,
      left,
      scale: 0.42 + depth * 0.58,
      top,
      zIndex: Math.round(depth * 100),
    };
  }) satisfies PlazaCharacterLayout[];
}

function getBubbleAlign(centerX: number, width: number) {
  if (centerX < width * 0.24) {
    return 'left' as const;
  }

  if (centerX > width * 0.76) {
    return 'right' as const;
  }

  return 'center' as const;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export default PlazaMainScreen;

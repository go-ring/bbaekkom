import { Animated, Image, View } from 'react-native';
import { useEffect, useRef } from 'react';

import CupCharacter from '../../assets/images/collection/CupCharacter';
import type {
  CharacterFaceAssets,
  CharacterFacePartKey,
  CharacterFacePosition,
} from '../../types/character';

const PARTS: CharacterFacePartKey[] = ['leftEye', 'rightEye', 'nose', 'mouth'];

type FacePartImageUrlKey =
  | 'leftEyeImageUrl'
  | 'rightEyeImageUrl'
  | 'noseImageUrl'
  | 'mouthImageUrl';

const PART_IMAGE_URL: Record<CharacterFacePartKey, FacePartImageUrlKey> = {
  leftEye: 'leftEyeImageUrl',
  rightEye: 'rightEyeImageUrl',
  nose: 'noseImageUrl',
  mouth: 'mouthImageUrl',
};

type CompositedCharacterArtworkProps = {
  baseImageUrl?: string | null;
  emotion?: string | null;
  faceAssets?: CharacterFaceAssets | CharacterFaceAssets[] | null;
  facePosition?: CharacterFacePosition | null;
  size: number;
  isListening?: boolean;
  isThinking?: boolean;
  animateFaceAssembly?: boolean;
  faceAssemblyTriggerKey?: number;
  hideFaceUntilAssembly?: boolean;
};

function CompositedCharacterArtwork({
  baseImageUrl,
  emotion,
  faceAssets,
  facePosition,
  size,
  isListening = false,
  isThinking = false,
  animateFaceAssembly = false,
  faceAssemblyTriggerKey = 0,
  hideFaceUntilAssembly = false,
}: CompositedCharacterArtworkProps) {
  const blinkScaleY = useRef(new Animated.Value(1)).current;
  const eyeScale = useRef(new Animated.Value(1)).current;
  const blinkAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const listenAnimRef = useRef<Animated.CompositeAnimation | null>(null);
  const faceOffsetY = useRef(new Animated.Value(0)).current;
  const facePartAssemblyValues = useRef(
    PARTS.reduce(
      (accumulator, partName) => {
        accumulator[partName] = new Animated.Value(
          animateFaceAssembly || hideFaceUntilAssembly ? 0 : 1,
        );
        return accumulator;
      },
      {} as Record<CharacterFacePartKey, Animated.Value>,
    ),
  ).current;

  useEffect(() => {
    let canceled = false;

    const startBlink = () => {
      const anim = Animated.loop(
        Animated.sequence([
          Animated.delay(2200),
          Animated.timing(blinkScaleY, {
            duration: 80,
            toValue: 0.08,
            useNativeDriver: true,
          }),
          Animated.timing(blinkScaleY, {
            duration: 110,
            toValue: 1,
            useNativeDriver: true,
          }),
          Animated.delay(1400),
          Animated.timing(blinkScaleY, {
            duration: 70,
            toValue: 0.12,
            useNativeDriver: true,
          }),
          Animated.timing(blinkScaleY, {
            duration: 100,
            toValue: 1,
            useNativeDriver: true,
          }),
        ]),
      );
      blinkAnimRef.current = anim;
      anim.start();
    };

    listenAnimRef.current?.stop();
    listenAnimRef.current = null;

    if (isThinking) {
      blinkAnimRef.current?.stop();
      blinkAnimRef.current = null;
      Animated.parallel([
        Animated.timing(blinkScaleY, {
          toValue: 0.1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(faceOffsetY, {
          toValue: -(size * 0.03),
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(eyeScale, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (isListening) {
      blinkAnimRef.current?.stop();
      blinkAnimRef.current = null;
      const listenAnim = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(blinkScaleY, {
              toValue: 1.18,
              duration: 260,
              useNativeDriver: true,
            }),
            Animated.timing(eyeScale, {
              toValue: 1.12,
              duration: 260,
              useNativeDriver: true,
            }),
            Animated.timing(faceOffsetY, {
              toValue: -(size * 0.018),
              duration: 260,
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(blinkScaleY, {
              toValue: 1,
              duration: 420,
              useNativeDriver: true,
            }),
            Animated.timing(eyeScale, {
              toValue: 1.04,
              duration: 420,
              useNativeDriver: true,
            }),
            Animated.timing(faceOffsetY, {
              toValue: 0,
              duration: 420,
              useNativeDriver: true,
            }),
          ]),
        ]),
      );
      listenAnimRef.current = listenAnim;
      listenAnim.start();
    } else {
      Animated.parallel([
        Animated.timing(blinkScaleY, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(faceOffsetY, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
        Animated.timing(eyeScale, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(() => {
        if (!canceled) {
          startBlink();
        }
      });
    }

    return () => {
      canceled = true;
      blinkAnimRef.current?.stop();
      blinkAnimRef.current = null;
      listenAnimRef.current?.stop();
      listenAnimRef.current = null;
    };
  }, [blinkScaleY, eyeScale, faceOffsetY, isListening, isThinking, size]);

  useEffect(() => {
    if (!animateFaceAssembly || faceAssemblyTriggerKey <= 0) {
      return;
    }

    PARTS.forEach((partName) => {
      facePartAssemblyValues[partName].setValue(0);
    });

    Animated.stagger(
      120,
      PARTS.map((partName) =>
        Animated.spring(facePartAssemblyValues[partName], {
          toValue: 1,
          friction: 5,
          tension: 120,
          useNativeDriver: true,
        }),
      ),
    ).start();
  }, [animateFaceAssembly, faceAssemblyTriggerKey, facePartAssemblyValues]);

  useEffect(() => {
    if (animateFaceAssembly || faceAssemblyTriggerKey > 0) {
      return;
    }

    PARTS.forEach((partName) => {
      facePartAssemblyValues[partName].setValue(hideFaceUntilAssembly ? 0 : 1);
    });
  }, [
    animateFaceAssembly,
    faceAssemblyTriggerKey,
    facePartAssemblyValues,
    hideFaceUntilAssembly,
  ]);

  if (!baseImageUrl) {
    return <CupCharacter />;
  }

  const selectedFaceAssets = selectFaceAssets(faceAssets, emotion);

  return (
    <View className="overflow-hidden" style={{ height: size, width: size }}>
      <Image
        className="absolute left-0 top-0 h-full w-full rounded-xl"
        resizeMode="contain"
        source={{ uri: baseImageUrl }}
      />

      {selectedFaceAssets && facePosition ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: size,
            height: size,
            transform: [{ translateY: faceOffsetY }],
          }}
        >
          {PARTS.map((partName) => {
            const target = facePosition.parts[partName];
            const metadata = selectedFaceAssets.partMetadata?.[partName];
            const imageUrl = selectedFaceAssets[PART_IMAGE_URL[partName]];

            if (!target || !metadata || !imageUrl) {
              return null;
            }

            const coreWidth = metadata.core?.width || 1;
            const coreHeight = metadata.core?.height || 1;
            const anchorX = metadata.anchor?.x ?? 0.5;
            const anchorY = metadata.anchor?.y ?? 0.5;
            const renderedWidth = (target.width * size) / coreWidth;
            const renderedHeight = (target.height * size) / coreHeight;
            const left = target.centerX * size - anchorX * renderedWidth;
            const top = target.centerY * size - anchorY * renderedHeight;
            const rotation = target.rotation ?? metadata.rotation ?? 0;
            const isEye = partName === 'leftEye' || partName === 'rightEye';
            const assemblyValue = facePartAssemblyValues[partName];
            const assemblyTranslateY = assemblyValue.interpolate({
              inputRange: [0, 1],
              outputRange: [-size * 0.34, 0],
            });
            const assemblyTranslateX = assemblyValue.interpolate({
              inputRange: [0, 1],
              outputRange: [
                partName === 'leftEye' || partName === 'nose'
                  ? -size * 0.18
                  : size * 0.18,
                0,
              ],
            });
            const assemblyScale = assemblyValue.interpolate({
              inputRange: [0, 0.72, 1],
              outputRange: [0.35, 1.16, 1],
            });

            return (
              <Animated.Image
                key={partName}
                resizeMode="stretch"
                source={{ uri: imageUrl }}
                style={{
                  height: renderedHeight,
                  left,
                  opacity: assemblyValue,
                  position: 'absolute',
                  top,
                  transform: [
                    { translateX: assemblyTranslateX },
                    { translateY: assemblyTranslateY },
                    { rotate: `${rotation}deg` },
                    { scale: assemblyScale },
                    ...(isEye
                      ? [{ scale: eyeScale }, { scaleY: blinkScaleY }]
                      : []),
                  ],
                  width: renderedWidth,
                }}
              />
            );
          })}
        </Animated.View>
      ) : null}
    </View>
  );
}

function selectFaceAssets(
  faceAssets: CharacterFaceAssets | CharacterFaceAssets[] | null | undefined,
  emotion: string | null | undefined,
) {
  if (!Array.isArray(faceAssets)) {
    return faceAssets ?? null;
  }

  const normalizedEmotion = emotion?.toUpperCase();

  return (
    faceAssets.find(
      (assets) => assets.emotion.toUpperCase() === normalizedEmotion,
    ) ??
    faceAssets.find((assets) => assets.emotion.toUpperCase() === 'HAPPY') ??
    faceAssets[0] ??
    null
  );
}

export default CompositedCharacterArtwork;

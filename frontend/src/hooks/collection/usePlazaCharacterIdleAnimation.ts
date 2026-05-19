import { useCallback, useEffect, useRef } from 'react';
import {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export type PlazaCharacterIdleAnimationConfig = {
  baseScale: number;
  baseZIndex: number;
  bounds: {
    maxX: number;
    maxY: number;
    minX: number;
    minY: number;
  };
  hopHeight: number;
  motionTarget?: {
    commandId: number;
    delayMs: number;
    durationScale: number;
    hopCount: number;
    snap?: boolean;
    x: number;
    y: number;
  } | null;
  perspectiveStrength: number;
};

export function usePlazaCharacterIdleAnimation({
  baseScale,
  baseZIndex,
  bounds,
  hopHeight,
  motionTarget,
  perspectiveStrength,
}: PlazaCharacterIdleAnimationConfig) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const bounce = useSharedValue(0);
  const scale = useSharedValue(baseScale);
  const lastCommandIdRef = useRef<number | null>(null);
  const motionCommandId = motionTarget?.commandId;
  const motionDelayMs = motionTarget?.delayMs;
  const motionDurationScale = motionTarget?.durationScale;
  const motionHopCount = motionTarget?.hopCount;
  const motionSnap = motionTarget?.snap === true;
  const motionX = motionTarget?.x;
  const motionY = motionTarget?.y;

  const snapToTarget = useCallback(
    (target: { x: number; y: number }) => {
      const nextX = clamp(target.x, bounds.minX, bounds.maxX);
      const nextY = clamp(target.y, bounds.minY, bounds.maxY);

      translateX.value = nextX;
      translateY.value = nextY;
      bounce.value = 0;
      scale.value = clamp(baseScale + nextY * perspectiveStrength, 0.48, 1.14);
    },
    [
      baseScale,
      bounce,
      bounds.maxX,
      bounds.maxY,
      bounds.minX,
      bounds.minY,
      perspectiveStrength,
      scale,
      translateX,
      translateY,
    ],
  );

  const animateHop = useCallback(
    (
      target: { x: number; y: number },
      hopCount: number,
      durationScale = 1,
    ) => {
      const xSteps = createSteps(translateX.value, target.x, hopCount);
      const ySteps = createSteps(translateY.value, target.y, hopCount);
      const hopDurations = Array.from({ length: hopCount }, () =>
        randomBetween(180, 320) * durationScale,
      );

      translateX.value = withSequence(
        ...xSteps.map((stepX, index) =>
          withTiming(stepX, {
            duration: hopDurations[index],
            easing: Easing.out(Easing.quad),
          }),
        ),
      );
      translateY.value = withSequence(
        ...ySteps.map((stepY, index) =>
          withTiming(stepY, {
            duration: hopDurations[index],
            easing: Easing.out(Easing.quad),
          }),
        ),
      );
      scale.value = withSequence(
        ...ySteps.map((stepY, index) =>
          withTiming(
            clamp(baseScale + stepY * perspectiveStrength, 0.48, 1.14),
            {
              duration: hopDurations[index],
              easing: Easing.out(Easing.quad),
            },
          ),
        ),
      );
      bounce.value = withSequence(
        ...hopDurations.flatMap((duration) => [
          withTiming(1, {
            duration: duration * 0.42,
            easing: Easing.out(Easing.quad),
          }),
          withTiming(0, {
            duration: duration * 0.58,
            easing: Easing.in(Easing.quad),
          }),
        ]),
      );
    },
    [baseScale, bounce, perspectiveStrength, scale, translateX, translateY],
  );

  useEffect(() => {
    if (
      motionCommandId === undefined ||
      motionDelayMs === undefined ||
      motionDurationScale === undefined ||
      motionHopCount === undefined ||
      motionX === undefined ||
      motionY === undefined ||
      lastCommandIdRef.current === motionCommandId
    ) {
      return;
    }

    lastCommandIdRef.current = motionCommandId;
    const timeoutId = setTimeout(() => {
      const target = {
        x: clamp(motionX, bounds.minX, bounds.maxX),
        y: clamp(motionY, bounds.minY, bounds.maxY),
      };

      if (motionSnap) {
        snapToTarget(target);
        return;
      }

      animateHop(target, motionHopCount, motionDurationScale);
    }, motionDelayMs);

    return () => clearTimeout(timeoutId);
  }, [
    animateHop,
    bounds,
    motionCommandId,
    motionDelayMs,
    motionDurationScale,
    motionHopCount,
    motionSnap,
    motionX,
    motionY,
    snapToTarget,
  ]);

  const animatedStyle = useAnimatedStyle(() => ({
    zIndex: Math.max(1, Math.round(baseZIndex + translateY.value)),
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value - hopHeight * bounce.value },
      { scale: scale.value },
    ],
  }));

  return {
    animatedStyle,
    snapToTarget,
  };
}

function createSteps(from: number, to: number, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const progress = (index + 1) / count;
    const wobble = index === count - 1 ? 0 : randomBetween(-1.2, 1.2);

    return from + (to - from) * progress + wobble;
  });
}

function randomBetween(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

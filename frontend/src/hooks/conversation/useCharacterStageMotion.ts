import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, type LayoutChangeEvent } from 'react-native';

export type CharacterMotionFocusMode = 'free' | 'listening' | 'speaking';

export type CharacterStagePoint = {
  x: number;
  y: number;
};

export type CharacterStageSnapshot = CharacterStagePoint & {
  scale: number;
};

type CharacterStageSize = {
  height: number;
  width: number;
};

type CharacterStageMotionOptions = {
  characterSize?: number;
  focusMode: CharacterMotionFocusMode;
  fieldTopRatio?: number;
  fieldBottomRatio?: number;
  interactionTarget?: CharacterStagePoint | null;
  interactionReachDistance?: number;
  isPaused?: boolean;
  onInteractionTargetReached?: () => void;
  onEngagedReached?: () => void;
};

const DEFAULT_CHARACTER_SIZE = 224;
const FREE_HOP_MIN_MS = 460;
const FREE_HOP_MAX_MS = 720;
const APPROACH_HOP_MS = 380;
export const DEFAULT_FIELD_TOP_RATIO = 0.4;
const ENGAGED_X_RATIO = 0.34;
const ENGAGED_Y_RATIO = 0.75;
export const DEFAULT_FIELD_BOTTOM_RATIO = ENGAGED_Y_RATIO;
const ENGAGED_SCALE = 0.72;
const FREE_HOP_MAX_DISTANCE = 74;
const FREE_HOP_MAX_VERTICAL_DISTANCE = 72;
const LARGE_DEPTH_THRESHOLD = 0.5;
const MOVE_SMALLER_PROBABILITY_WHEN_LARGE = 0.86;
const FREE_HOP_HEIGHT = 24;
const APPROACH_HOP_HEIGHT = 30;
const MAX_TRAVEL_LEAN_DEGREES = 4.5;

function useCharacterStageMotion({
  characterSize = DEFAULT_CHARACTER_SIZE,
  focusMode,
  fieldTopRatio = DEFAULT_FIELD_TOP_RATIO,
  fieldBottomRatio = DEFAULT_FIELD_BOTTOM_RATIO,
  interactionTarget = null,
  interactionReachDistance = 0,
  isPaused = false,
  onInteractionTargetReached,
  onEngagedReached,
}: CharacterStageMotionOptions) {
  const [stageSize, setStageSize] = useState<CharacterStageSize>({
    height: 0,
    width: 0,
  });
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.88)).current;
  const hopProgress = useRef(new Animated.Value(0)).current;
  const hopHeight = useRef(new Animated.Value(FREE_HOP_HEIGHT)).current;
  const hopScaleX = useRef(new Animated.Value(1)).current;
  const hopScaleY = useRef(new Animated.Value(1)).current;
  const sway = useRef(new Animated.Value(0)).current;
  const travelLean = useRef(new Animated.Value(0)).current;
  const currentPointRef = useRef<CharacterStagePoint>({ x: 0, y: 0 });
  const moveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeAnimationRef = useRef<Animated.CompositeAnimation | null>(null);

  const characterHalfSize = characterSize / 2;
  const characterVisualRadius = characterSize * 0.64;
  const isEngaged = focusMode !== 'free';

  const getFieldTop = useCallback(
    (height: number) => height * fieldTopRatio,
    [fieldTopRatio],
  );
  const getFieldBottom = useCallback(
    (height: number) => height * fieldBottomRatio,
    [fieldBottomRatio],
  );
  const getFieldDepth = useCallback(
    (y: number, height: number) =>
      clamp(
        (y - getFieldTop(height)) /
          Math.max(getFieldBottom(height) - getFieldTop(height), 1),
        0,
        1,
      ),
    [getFieldBottom, getFieldTop],
  );
  const getPerspectiveScale = useCallback(
    (y: number, height: number, engaged = false) => {
      const fieldDepth = getFieldDepth(y, height);

      if (engaged) {
        return ENGAGED_SCALE;
      }

      if (fieldDepth < 0.5) {
        return interpolate(fieldDepth / 0.5, 0.16, 0.44);
      }

      return interpolate((fieldDepth - 0.5) / 0.5, 0.44, ENGAGED_SCALE);
    },
    [getFieldDepth],
  );
  const nearUserPoint = useMemo<CharacterStagePoint>(
    () => ({
      x: stageSize.width * ENGAGED_X_RATIO,
      y: stageSize.height * ENGAGED_Y_RATIO,
    }),
    [stageSize.height, stageSize.width],
  );

  const handleStageLayout = useCallback((event: LayoutChangeEvent) => {
    const { height, width } = event.nativeEvent.layout;
    setStageSize({ height, width });
  }, []);

  useEffect(() => {
    if (!stageSize.width || !stageSize.height) {
      return;
    }

    const initialPoint = getRandomStagePoint(
      stageSize.width,
      stageSize.height,
      getFieldTop,
      getFieldBottom,
    );
    currentPointRef.current = initialPoint;
    translateX.setValue(initialPoint.x);
    translateY.setValue(initialPoint.y);
    scale.setValue(getPerspectiveScale(initialPoint.y, stageSize.height));
    hopProgress.setValue(0);
    hopScaleX.setValue(1);
    hopScaleY.setValue(1);
    travelLean.setValue(0);
  }, [
    getFieldBottom,
    getFieldDepth,
    getFieldTop,
    getPerspectiveScale,
    hopProgress,
    hopScaleX,
    hopScaleY,
    scale,
    stageSize.height,
    stageSize.width,
    translateX,
    translateY,
    travelLean,
  ]);

  useEffect(() => {
    const swayAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(sway, {
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          toValue: 1,
          useNativeDriver: true,
        }),
        Animated.timing(sway, {
          duration: 1200,
          easing: Easing.inOut(Easing.sin),
          toValue: 0,
          useNativeDriver: true,
        }),
      ]),
    );

    swayAnimation.start();

    return () => {
      swayAnimation.stop();
    };
  }, [sway]);

  useEffect(() => {
    if (!stageSize.width || !stageSize.height) {
      return;
    }

    clearMoveTimeout(moveTimeoutRef);
    activeAnimationRef.current?.stop();

    if (isPaused) {
      return () => {
        clearMoveTimeout(moveTimeoutRef);
        activeAnimationRef.current?.stop();
      };
    }

    if (interactionTarget) {
      let currentX = currentPointRef.current.x;
      let currentY = currentPointRef.current.y;
      let hasReachedInteractionTarget = false;
      const scaledReachDistance = getScaledReachDistance(interactionTarget);
      const handleInteractionMove = () => {
        if (hasReachedInteractionTarget) {
          return;
        }

        if (
          getDistance({ x: currentX, y: currentY }, interactionTarget) <=
          scaledReachDistance
        ) {
          hasReachedInteractionTarget = true;
          onInteractionTargetReached?.();
        }
      };
      const translateXListenerId = translateX.addListener(({ value }) => {
        currentX = value;
        handleInteractionMove();
      });
      const translateYListenerId = translateY.addListener(({ value }) => {
        currentY = value;
        handleInteractionMove();
      });

      approachToPoint(interactionTarget, onInteractionTargetReached);
      return () => {
        translateX.removeListener(translateXListenerId);
        translateY.removeListener(translateYListenerId);
        clearMoveTimeout(moveTimeoutRef);
        activeAnimationRef.current?.stop();
      };
    }

    if (!isEngaged) {
      moveFreely();
      return () => {
        clearMoveTimeout(moveTimeoutRef);
        activeAnimationRef.current?.stop();
      };
    }

    approachToPoint(nearUserPoint, onEngagedReached);

    return () => {
      clearMoveTimeout(moveTimeoutRef);
      activeAnimationRef.current?.stop();
    };

    function moveFreely() {
      const nextPoint = getNearbyStagePoint(
        currentPointRef.current,
        stageSize.width,
        stageSize.height,
        getFieldTop,
        getFieldBottom,
        getFieldDepth,
      );
      const duration =
        FREE_HOP_MIN_MS + Math.random() * (FREE_HOP_MAX_MS - FREE_HOP_MIN_MS);

      moveByHop(nextPoint, duration, () => {
        moveTimeoutRef.current = setTimeout(
          moveFreely,
          520 + Math.random() * 1100,
        );
      });
    }

    function approachToPoint(
      targetPoint: CharacterStagePoint,
      onReached?: () => void,
    ) {
      const startPoint = currentPointRef.current;
      const distance = getDistance(startPoint, targetPoint);
      const scaledReachDistance = getScaledReachDistance(targetPoint);
      const targetDistance = Math.max(distance - scaledReachDistance, 0);
      const targetProgress =
        distance <= 0 ? 1 : clamp(targetDistance / distance, 0, 1);
      const hopCount = clamp(Math.ceil(distance / 82), 3, 7);
      const approachPoints = Array.from({ length: hopCount }, (_, index) => {
        const progress = ((index + 1) / hopCount) * targetProgress;

        return {
          x: interpolate(progress, startPoint.x, targetPoint.x),
          y: interpolate(progress, startPoint.y, targetPoint.y),
        };
      });

      moveAlongHopPath(approachPoints, 0, onReached);
    }

    function getScaledReachDistance(targetPoint: CharacterStagePoint) {
      const baseReachDistance =
        interactionReachDistance > 0
          ? interactionReachDistance
          : characterVisualRadius;

      return (
        baseReachDistance *
        getPerspectiveScale(targetPoint.y, stageSize.height, false)
      );
    }

    function moveAlongHopPath(
      points: CharacterStagePoint[],
      index = 0,
      onReached?: () => void,
    ) {
      const point = points[index];

      if (!point) {
        onReached?.();
        return;
      }

      moveByHop(point, APPROACH_HOP_MS, () => {
        if (index >= points.length - 1) {
          onReached?.();
          return;
        }

        moveTimeoutRef.current = setTimeout(() => {
          moveAlongHopPath(points, index + 1, onReached);
        }, 70);
      });
    }

    function moveByHop(
      point: CharacterStagePoint,
      duration: number,
      onComplete?: () => void,
    ) {
      const startPoint = currentPointRef.current;
      const distance = getDistance(startPoint, point);
      const isApproaching = isEngaged || Boolean(interactionTarget);
      const travelLeanDegrees = clamp(
        ((point.x - startPoint.x) / Math.max(distance, 1)) *
          MAX_TRAVEL_LEAN_DEGREES,
        -MAX_TRAVEL_LEAN_DEGREES,
        MAX_TRAVEL_LEAN_DEGREES,
      );

      hopProgress.setValue(0);
      hopHeight.setValue(isApproaching ? APPROACH_HOP_HEIGHT : FREE_HOP_HEIGHT);
      hopScaleX.setValue(1);
      hopScaleY.setValue(1);

      activeAnimationRef.current = Animated.parallel([
        Animated.timing(translateX, {
          duration,
          easing: Easing.out(Easing.quad),
          toValue: point.x,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          duration,
          easing: Easing.out(Easing.quad),
          toValue: point.y,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          duration,
          easing: Easing.out(Easing.quad),
          toValue: getPerspectiveScale(point.y, stageSize.height, isEngaged),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(hopProgress, {
            duration: duration * 0.42,
            easing: Easing.out(Easing.quad),
            toValue: 1,
            useNativeDriver: true,
          }),
          Animated.timing(hopProgress, {
            duration: duration * 0.58,
            easing: Easing.in(Easing.quad),
            toValue: 0,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(hopScaleX, {
            duration: duration * 0.16,
            easing: Easing.out(Easing.quad),
            toValue: 1.1,
            useNativeDriver: true,
          }),
          Animated.timing(hopScaleX, {
            duration: duration * 0.26,
            easing: Easing.out(Easing.quad),
            toValue: 0.94,
            useNativeDriver: true,
          }),
          Animated.timing(hopScaleX, {
            duration: duration * 0.42,
            easing: Easing.in(Easing.quad),
            toValue: 1.08,
            useNativeDriver: true,
          }),
          Animated.timing(hopScaleX, {
            duration: duration * 0.16,
            easing: Easing.out(Easing.quad),
            toValue: 1,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(hopScaleY, {
            duration: duration * 0.16,
            easing: Easing.out(Easing.quad),
            toValue: 0.9,
            useNativeDriver: true,
          }),
          Animated.timing(hopScaleY, {
            duration: duration * 0.26,
            easing: Easing.out(Easing.quad),
            toValue: 1.12,
            useNativeDriver: true,
          }),
          Animated.timing(hopScaleY, {
            duration: duration * 0.42,
            easing: Easing.in(Easing.quad),
            toValue: 0.92,
            useNativeDriver: true,
          }),
          Animated.timing(hopScaleY, {
            duration: duration * 0.16,
            easing: Easing.out(Easing.quad),
            toValue: 1,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(travelLean, {
            duration: duration * 0.28,
            easing: Easing.out(Easing.quad),
            toValue: travelLeanDegrees,
            useNativeDriver: true,
          }),
          Animated.timing(travelLean, {
            duration: duration * 0.52,
            easing: Easing.inOut(Easing.sin),
            toValue: travelLeanDegrees * 0.45,
            useNativeDriver: true,
          }),
          Animated.timing(travelLean, {
            duration: duration * 0.2,
            easing: Easing.out(Easing.quad),
            toValue: 0,
            useNativeDriver: true,
          }),
        ]),
      ]);

      activeAnimationRef.current.start(({ finished }) => {
        if (finished) {
          currentPointRef.current = point;
          onComplete?.();
        }
      });
    }
  }, [
    characterVisualRadius,
    getFieldBottom,
    getFieldDepth,
    getFieldTop,
    getPerspectiveScale,
    hopHeight,
    hopProgress,
    hopScaleX,
    hopScaleY,
    interactionTarget,
    interactionReachDistance,
    isPaused,
    isEngaged,
    nearUserPoint,
    onEngagedReached,
    onInteractionTargetReached,
    scale,
    stageSize.height,
    stageSize.width,
    translateX,
    translateY,
    travelLean,
  ]);

  const hopTranslateY = hopProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -1],
  });
  const hopLiftY = Animated.multiply(hopTranslateY, hopHeight);
  const swayAngle = sway.interpolate({
    inputRange: [0, 1],
    outputRange: [-1.6, 1.6],
  });
  const characterRotate = Animated.add(swayAngle, travelLean).interpolate({
    inputRange: [-8, 8],
    outputRange: ['-8deg', '8deg'],
    extrapolate: 'clamp',
  });
  const getCurrentCharacterSnapshot =
    useCallback(async (): Promise<CharacterStageSnapshot> => {
      clearMoveTimeout(moveTimeoutRef);
      activeAnimationRef.current?.stop();

      const [x, y, hopProgressValue, hopHeightValue, scaleValue] =
        await Promise.all([
          readAnimatedNumber(translateX),
          readAnimatedNumber(translateY),
          readAnimatedNumber(hopProgress),
          readAnimatedNumber(hopHeight),
          readAnimatedNumber(scale),
        ]);
      const hopOffsetY = -hopHeightValue * hopProgressValue;

      currentPointRef.current = { x, y };

      return {
        scale: scaleValue,
        x,
        y: y + hopOffsetY,
      };
    }, [hopHeight, hopProgress, scale, translateX, translateY]);

  const characterMotionStyle = {
    height: characterSize,
    left: 0,
    position: 'absolute' as const,
    top: 0,
    transform: [
      { translateX },
      { translateY },
      { translateX: -characterHalfSize },
      { translateY: -characterHalfSize },
      { translateY: hopLiftY },
      { rotate: characterRotate },
      { scale },
      { scaleX: hopScaleX },
      { scaleY: hopScaleY },
    ],
    width: characterSize,
  };

  return {
    characterMotionStyle,
    getCurrentCharacterSnapshot,
    handleStageLayout,
    stageSize,
  };
}

function getRandomStagePoint(
  width: number,
  height: number,
  getFieldTop: (height: number) => number,
  getFieldBottom: (height: number) => number,
): CharacterStagePoint {
  const top = getFieldTop(height);
  const bottom = getFieldBottom(height);
  const y = top + Math.random() * (bottom - top);
  const depth = y / Math.max(height, 1);
  const depthPadding = interpolate(depth, 38, 92);

  return {
    x: clamp(
      depthPadding + Math.random() * Math.max(width - depthPadding * 2, 1),
      depthPadding,
      width - depthPadding,
    ),
    y,
  };
}

function getNearbyStagePoint(
  currentPoint: CharacterStagePoint,
  width: number,
  height: number,
  getFieldTop: (height: number) => number,
  getFieldBottom: (height: number) => number,
  getFieldDepth: (y: number, height: number) => number,
): CharacterStagePoint {
  const top = getFieldTop(height);
  const bottom = getFieldBottom(height);
  const currentDepth = getFieldDepth(currentPoint.y, height);
  const shouldMoveSmaller =
    currentDepth >= LARGE_DEPTH_THRESHOLD &&
    Math.random() < MOVE_SMALLER_PROBABILITY_WHEN_LARGE;
  const verticalDelta = shouldMoveSmaller
    ? -Math.random() * FREE_HOP_MAX_VERTICAL_DISTANCE
    : (Math.random() * 2 - 1) * FREE_HOP_MAX_VERTICAL_DISTANCE;
  const nextY = clamp(currentPoint.y + verticalDelta, top, bottom);
  const depth = nextY / Math.max(height, 1);
  const depthPadding = interpolate(depth, 38, 92);
  const nextX = clamp(
    currentPoint.x + (Math.random() * 2 - 1) * FREE_HOP_MAX_DISTANCE,
    depthPadding,
    width - depthPadding,
  );

  return {
    x: nextX,
    y: nextY,
  };
}

function getDistance(left: CharacterStagePoint, right: CharacterStagePoint) {
  const x = left.x - right.x;
  const y = left.y - right.y;

  return Math.sqrt(x * x + y * y);
}

function interpolate(progress: number, min: number, max: number) {
  return min + progress * (max - min);
}

function readAnimatedNumber(value: Animated.Value) {
  return new Promise<number>((resolve) => {
    value.stopAnimation(resolve);
  });
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function clearMoveTimeout(
  ref: React.MutableRefObject<ReturnType<typeof setTimeout> | null>,
) {
  if (ref.current) {
    clearTimeout(ref.current);
    ref.current = null;
  }
}

export default useCharacterStageMotion;

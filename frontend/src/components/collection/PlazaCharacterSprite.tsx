import { useEffect, useRef, useState } from 'react';
import { PanResponder, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { usePlazaCharacterIdleAnimation } from '../../hooks/collection/usePlazaCharacterIdleAnimation';
import type { PlazaMotionTarget } from '../../hooks/collection/usePlazaCrowdController';
import {
  type PlazaSpecialAction,
  usePlazaSpecialActionCycle,
} from '../../hooks/collection/usePlazaSpecialActionCycle';
import type { CharacterSummary } from '../../types/character';
import {
  getCharacterDisplayImageUrl,
  getCharacterDisplayName,
} from '../../utils/collection/characterDisplay';
import CharacterArtwork from './CharacterArtwork';
import PlazaSurpriseAnimation from './PlazaSurpriseAnimation';
import PlazaWiggleAnimation from './PlazaWiggleAnimation';
import SpeechBubble from './SpeechBubble';
import GreetingHandAnimation from '../conversation/GreetingHandAnimation';
import HappyJumpAnimation from '../conversation/HappyJumpAnimation';
import LaughRollAnimation from '../conversation/LaughRollAnimation';

const GATHER_REACTION_HEARTS = ['❤️', '🧡', '💛', '💚', '💙'];
const PRESS_REACTION_ACTIONS: PlazaSpecialAction[] = [
  'wave',
  'happyJump',
  'laughRoll',
  'wiggle',
  'surprise',
];
const DRAG_SPEECH_MESSAGES = [
  '끌려간다~',
  '놓아줘!',
  '우와~',
  '어디 가?',
  '살살~',
  '빙글빙글~',
  '잡혔다!',
];
const DRAG_START_THRESHOLD = 6;
const TAP_RELEASE_THRESHOLD = 8;

export type PlazaCharacterLayout = {
  bubbleAlign: 'center' | 'left' | 'right';
  bounds: {
    maxX: number;
    maxY: number;
    minX: number;
    minY: number;
  };
  centerX: number;
  centerY: number;
  left: number;
  scale: number;
  top: number;
  zIndex: number;
};

function PlazaCharacterSprite({
  character,
  currentPosition,
  layout,
  motionTarget,
  onDragEnd,
  speechBubbleMessage,
}: {
  character: CharacterSummary;
  currentPosition: {
    x: number;
    y: number;
  };
  layout: PlazaCharacterLayout;
  motionTarget: PlazaMotionTarget | null;
  onDragEnd: (point: { x: number; y: number }) => void;
  speechBubbleMessage: string | null;
}) {
  const revealOpacity = useSharedValue(0.2);
  const revealHopY = useSharedValue(0);
  const dragBounceY = useSharedValue(0);
  const dragRotate = useSharedValue(0);
  const dragScale = useSharedValue(1);
  const [isDragging, setIsDragging] = useState(false);
  const { animatedStyle, snapToTarget } = usePlazaCharacterIdleAnimation({
    baseScale: layout.scale,
    baseZIndex: layout.zIndex,
    bounds: layout.bounds,
    motionTarget: !isDragging && motionTarget
      ? {
          commandId: motionTarget.commandId,
          delayMs: motionTarget.delayMs,
          durationScale: motionTarget.durationScale,
          hopCount: motionTarget.hopCount,
          snap: motionTarget.snap,
          x: motionTarget.x - layout.centerX,
          y: motionTarget.y - layout.centerY,
        }
      : null,
    hopHeight: 9 + (layout.zIndex % 3) * 3,
    perspectiveStrength: 0.0065,
  });
  const specialAction = usePlazaSpecialActionCycle(
    character.characterId,
    !isDragging,
  );
  const [pressReaction, setPressReaction] = useState<{
    action: PlazaSpecialAction;
    triggerKey: number;
  }>({ action: 'wave', triggerKey: 0 });
  const [isGatherBubbleVisible, setIsGatherBubbleVisible] = useState(false);
  const [gatherBubbleHeart, setGatherBubbleHeart] = useState(
    GATHER_REACTION_HEARTS[0],
  );
  const [dragSpeechMessage, setDragSpeechMessage] = useState<string | null>(
    null,
  );
  const lastGatherBubbleCommandIdRef = useRef<number | null>(null);
  const currentPositionRef = useRef(currentPosition);
  const dragSpeechTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const dragSpeechHideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const isDraggingRef = useRef(false);
  const dragStartPositionRef = useRef(currentPosition);
  const layoutCenterRef = useRef({ x: layout.centerX, y: layout.centerY });
  const onDragEndRef = useRef(onDragEnd);
  const snapToTargetRef = useRef(snapToTarget);
  const motionCommandId = motionTarget?.commandId;
  const motionDelayMs = motionTarget?.delayMs;
  const shouldSnapToMotionTarget = motionTarget?.snap === true;
  const shouldShowReaction = motionTarget?.showReaction === true;
  const revealStyle = useAnimatedStyle(() => ({
    opacity: revealOpacity.value,
  }));
  const revealHopStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: revealHopY.value }],
  }));
  const dragStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: dragBounceY.value },
      { rotate: `${dragRotate.value}deg` },
      { scale: dragScale.value },
    ],
  }));
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dx) > DRAG_START_THRESHOLD ||
        Math.abs(gestureState.dy) > DRAG_START_THRESHOLD,
      onPanResponderGrant: () => {
        dragScale.value = withTiming(1.08, {
          duration: 140,
          easing: Easing.out(Easing.quad),
        });
        dragStartPositionRef.current = currentPositionRef.current;
        isDraggingRef.current = true;
        setIsDragging(true);
        scheduleDragSpeech();
        dragRotate.value = withRepeat(
          withSequence(
            withTiming(-8, {
              duration: 120,
              easing: Easing.inOut(Easing.quad),
            }),
            withTiming(8, {
              duration: 120,
              easing: Easing.inOut(Easing.quad),
            }),
          ),
          -1,
          true,
        );
        dragBounceY.value = withRepeat(
          withSequence(
            withTiming(-9, {
              duration: 170,
              easing: Easing.out(Easing.quad),
            }),
            withTiming(2, {
              duration: 210,
              easing: Easing.in(Easing.quad),
            }),
          ),
          -1,
          false,
        );
      },
      onPanResponderMove: (_, gestureState) => {
        const dragPoint = {
          x: dragStartPositionRef.current.x + gestureState.dx,
          y: dragStartPositionRef.current.y + gestureState.dy,
        };

        snapToTargetRef.current({
          x: dragPoint.x - layoutCenterRef.current.x,
          y: dragPoint.y - layoutCenterRef.current.y,
        });
      },
      onPanResponderRelease: (_, gestureState) => {
        const isTap =
          Math.abs(gestureState.dx) < TAP_RELEASE_THRESHOLD &&
          Math.abs(gestureState.dy) < TAP_RELEASE_THRESHOLD;

        if (isTap) {
          triggerPressReaction();
          stopDragSpeech();
          isDraggingRef.current = false;
          setIsDragging(false);
          releaseDrag();
        } else {
          const dropPoint = {
            x: dragStartPositionRef.current.x + gestureState.dx,
            y: dragStartPositionRef.current.y + gestureState.dy,
          };

          snapToTargetRef.current({
            x: dropPoint.x - layoutCenterRef.current.x,
            y: dropPoint.y - layoutCenterRef.current.y,
          });
          onDragEndRef.current(dropPoint);
          stopDragSpeech();
          isDraggingRef.current = false;
          setIsDragging(false);
          releaseDrag();
        }
      },
      onPanResponderTerminate: () => {
        stopDragSpeech();
        isDraggingRef.current = false;
        setIsDragging(false);
        releaseDrag();
      },
      onStartShouldSetPanResponder: () => true,
    }),
  ).current;

  useEffect(() => {
    currentPositionRef.current = currentPosition;
    layoutCenterRef.current = { x: layout.centerX, y: layout.centerY };
    onDragEndRef.current = onDragEnd;
    snapToTargetRef.current = snapToTarget;
  }, [currentPosition, layout.centerX, layout.centerY, onDragEnd, snapToTarget]);

  useEffect(() => {
    return () => {
      clearDragSpeechTimers();
    };
  }, []);

  function triggerPressReaction() {
    setPressReaction((current) => ({
      action: getRandomPressReactionAction(),
      triggerKey: current.triggerKey + 1,
    }));
  }

  function scheduleDragSpeech(delayMs = randomBetween(350, 900)) {
    clearDragSpeechTimers();
    dragSpeechTimeoutRef.current = setTimeout(() => {
      if (!isDraggingRef.current) {
        return;
      }

      if (Math.random() < 0.62) {
        setDragSpeechMessage(getRandomDragSpeechMessage());
        dragSpeechHideTimeoutRef.current = setTimeout(() => {
          setDragSpeechMessage(null);
        }, randomBetween(650, 1050));
      }

      scheduleDragSpeech(randomBetween(950, 1750));
    }, delayMs);
  }

  function stopDragSpeech() {
    clearDragSpeechTimers();
    setDragSpeechMessage(null);
  }

  function clearDragSpeechTimers() {
    if (dragSpeechTimeoutRef.current) {
      clearTimeout(dragSpeechTimeoutRef.current);
      dragSpeechTimeoutRef.current = null;
    }

    if (dragSpeechHideTimeoutRef.current) {
      clearTimeout(dragSpeechHideTimeoutRef.current);
      dragSpeechHideTimeoutRef.current = null;
    }
  }

  function releaseDrag() {
    dragRotate.value = withTiming(0, {
      duration: 180,
      easing: Easing.out(Easing.quad),
    });
    dragBounceY.value = withTiming(0, {
      duration: 160,
      easing: Easing.out(Easing.quad),
    });
    dragScale.value = withTiming(1, {
      duration: 180,
      easing: Easing.out(Easing.quad),
    });
  }

  useEffect(() => {
    if (!shouldSnapToMotionTarget) {
      return;
    }

    dragBounceY.value = 0;
  }, [dragBounceY, motionCommandId, shouldSnapToMotionTarget]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      revealHopY.value = withSequence(
        withTiming(-10, {
          duration: 140,
          easing: Easing.out(Easing.quad),
        }),
        withTiming(0, {
          duration: 180,
          easing: Easing.in(Easing.quad),
        }),
      );
    }, 100);

    revealOpacity.value = 0.2;
    revealOpacity.value = withTiming(1, {
      duration: 650,
      easing: Easing.out(Easing.quad),
    });

    return () => clearTimeout(timeoutId);
  }, [character.characterId, revealHopY, revealOpacity]);

  useEffect(() => {
    if (
      motionCommandId === undefined ||
      motionDelayMs === undefined ||
      !shouldShowReaction ||
      lastGatherBubbleCommandIdRef.current === motionCommandId
    ) {
      return;
    }

    lastGatherBubbleCommandIdRef.current = motionCommandId;
    const showTimeoutId = setTimeout(() => {
      setGatherBubbleHeart(getRandomGatherReactionHeart());
      setIsGatherBubbleVisible(true);
    }, motionDelayMs);
    const hideTimeoutId = setTimeout(() => {
      setIsGatherBubbleVisible(false);
    }, motionDelayMs + 500);

    return () => {
      clearTimeout(showTimeoutId);
      clearTimeout(hideTimeoutId);
    };
  }, [motionCommandId, motionDelayMs, shouldShowReaction]);

  return (
    <Animated.View
      className="absolute items-center justify-center"
      style={[getContainerStyle(layout), animatedStyle, revealStyle]}
    >
      <Animated.View style={revealHopStyle}>
        {isGatherBubbleVisible ? (
          <GatherReactionBubble
            align={layout.bubbleAlign}
            heart={gatherBubbleHeart}
          />
        ) : (
          <SpeechBubble
            align={layout.bubbleAlign}
            message={dragSpeechMessage ?? speechBubbleMessage ?? ''}
            visible={dragSpeechMessage !== null || speechBubbleMessage !== null}
          />
        )}
        <Animated.View
          {...panResponder.panHandlers}
          accessible
          accessibilityLabel={`${getCharacterDisplayName(character)} 반응 보기`}
          accessibilityRole="button"
          style={dragStyle}
        >
          <View>
            <HappyJumpAnimation
              triggerKey={
                getActionTriggerKey('happyJump', specialAction, pressReaction)
              }
              variant="sprite"
            >
              <LaughRollAnimation
                triggerKey={
                  getActionTriggerKey('laughRoll', specialAction, pressReaction)
                }
                variant="sprite"
              >
                <PlazaWiggleAnimation
                  triggerKey={
                    getActionTriggerKey('wiggle', specialAction, pressReaction)
                  }
                >
                  <PlazaSurpriseAnimation
                    triggerKey={
                      getActionTriggerKey(
                        'surprise',
                        specialAction,
                        pressReaction,
                      )
                    }
                  >
                    <CharacterArtwork
                      imageUrl={getCharacterDisplayImageUrl(character)}
                      sizeClassName="h-28 w-28"
                    />
                  </PlazaSurpriseAnimation>
                </PlazaWiggleAnimation>
              </LaughRollAnimation>
            </HappyJumpAnimation>
            <GreetingHandAnimation
              placement="sprite"
              triggerKey={
                getActionTriggerKey('wave', specialAction, pressReaction)
              }
            />
          </View>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

function getActionTriggerKey(
  action: PlazaSpecialAction,
  specialAction: {
    action: PlazaSpecialAction;
    triggerKey: number;
  },
  pressReaction: {
    action: PlazaSpecialAction;
    triggerKey: number;
  },
) {
  const automaticTriggerKey =
    specialAction.action === action ? specialAction.triggerKey : 0;
  const pressTriggerKey =
    pressReaction.action === action ? pressReaction.triggerKey * 1000 : 0;

  return automaticTriggerKey + pressTriggerKey;
}

function getRandomPressReactionAction() {
  return PRESS_REACTION_ACTIONS[
    Math.floor(Math.random() * PRESS_REACTION_ACTIONS.length)
  ];
}

function GatherReactionBubble({
  align,
  heart,
}: {
  align: 'center' | 'left' | 'right';
  heart: string;
}) {
  const { width } = useWindowDimensions();
  const bubbleWidth = clamp(width * 0.34, 104, 136);

  return (
    <View
      className={`absolute -top-12 z-50 flex-row ${getBubbleWrapperClassName(
        align,
      )}`}
      pointerEvents="none"
      style={{ width: bubbleWidth }}
    >
      <View className="rounded-full border border-white/70 bg-white/95 px-4 py-2 shadow-sm">
        <Text className="text-center font-cafe text-lg leading-6 text-[#3F5F2C]">
          {heart}
        </Text>
      </View>
    </View>
  );
}

function getRandomGatherReactionHeart() {
  return GATHER_REACTION_HEARTS[
    Math.floor(Math.random() * GATHER_REACTION_HEARTS.length)
  ];
}

function getRandomDragSpeechMessage() {
  return DRAG_SPEECH_MESSAGES[
    Math.floor(Math.random() * DRAG_SPEECH_MESSAGES.length)
  ];
}

function randomBetween(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function getBubbleWrapperClassName(align: 'center' | 'left' | 'right') {
  if (align === 'left') {
    return 'left-0 justify-start';
  }

  if (align === 'right') {
    return 'right-0 justify-end';
  }

  return 'self-center justify-center';
}

function getContainerStyle(layout: PlazaCharacterLayout) {
  return {
    left: layout.left,
    top: layout.top,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export default PlazaCharacterSprite;

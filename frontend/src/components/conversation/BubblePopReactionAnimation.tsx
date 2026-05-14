import { useEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type BubblePopReactionAnimationProps = {
  children: ReactNode;
  direction: -1 | 1;
  onComplete?: () => void;
  triggerKey: number;
};

const ANTICIPATE_MS = 90;
const POP_RECOIL_MS = 180;
const LAND_MS = 170;
const REBOUND_MS = 150;
const RETURN_MS = 240;
const SETTLE_MS = 180;
const TOTAL_MS =
  ANTICIPATE_MS + POP_RECOIL_MS + LAND_MS + REBOUND_MS + RETURN_MS + SETTLE_MS;
const IMPACT_PARTICLES = [
  { x: -44, y: -38, size: 10 },
  { x: -22, y: -62, size: 7 },
  { x: 26, y: -56, size: 8 },
  { x: 48, y: -28, size: 6 },
] as const;

function BubblePopReactionAnimation({
  children,
  direction,
  onComplete,
  triggerKey,
}: BubblePopReactionAnimationProps) {
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const rotate = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const particleProgress = useSharedValue(0);
  const exclamationProgress = useSharedValue(0);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (triggerKey <= 0) {
      return;
    }

    translateX.value = 0;
    translateY.value = 0;
    rotate.value = 0;
    scaleX.value = 1;
    scaleY.value = 1;
    particleProgress.value = 0;
    exclamationProgress.value = 0;

    translateX.value = withSequence(
      withTiming(direction * -10, {
        duration: ANTICIPATE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(direction * 58, {
        duration: POP_RECOIL_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(direction * 72, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(direction * 34, {
        duration: REBOUND_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(direction * 0, {
        duration: RETURN_MS,
        easing: Easing.inOut(Easing.cubic),
      }),
      withTiming(0, { duration: SETTLE_MS }),
    );
    translateY.value = withSequence(
      withTiming(10, {
        duration: ANTICIPATE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(-56, {
        duration: POP_RECOIL_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(16, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(-18, {
        duration: REBOUND_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(0, {
        duration: RETURN_MS,
        easing: Easing.out(Easing.back(1.4)),
      }),
      withTiming(0, { duration: SETTLE_MS }),
    );

    rotate.value = withSequence(
      withTiming(direction * -5, {
        duration: ANTICIPATE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(direction * 24, {
        duration: POP_RECOIL_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(direction * -10, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(direction * 8, {
        duration: REBOUND_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(0, {
        duration: RETURN_MS,
        easing: Easing.out(Easing.back(1.8)),
      }),
      withTiming(0, { duration: SETTLE_MS }),
    );
    scaleX.value = withSequence(
      withTiming(1.14, {
        duration: ANTICIPATE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(0.9, {
        duration: POP_RECOIL_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(1.18, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(0.96, {
        duration: REBOUND_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(1, {
        duration: RETURN_MS,
        easing: Easing.out(Easing.back(1.5)),
      }),
      withTiming(1, { duration: SETTLE_MS }),
    );
    scaleY.value = withSequence(
      withTiming(0.86, {
        duration: ANTICIPATE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(1.2, {
        duration: POP_RECOIL_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(0.82, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(1.08, {
        duration: REBOUND_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(1, {
        duration: RETURN_MS,
        easing: Easing.out(Easing.back(1.5)),
      }),
      withTiming(1, { duration: SETTLE_MS }),
    );
    particleProgress.value = withDelay(
      ANTICIPATE_MS,
      withSequence(
        withTiming(1, {
          duration: POP_RECOIL_MS + LAND_MS,
          easing: Easing.out(Easing.cubic),
        }),
        withTiming(0, {
          duration: REBOUND_MS,
          easing: Easing.in(Easing.quad),
        }),
      ),
    );
    exclamationProgress.value = withDelay(
      ANTICIPATE_MS,
      withSequence(
        withTiming(1, {
          duration: 130,
          easing: Easing.out(Easing.back(1.8)),
        }),
        withTiming(1, { duration: POP_RECOIL_MS + LAND_MS }),
        withTiming(0, {
          duration: 150,
          easing: Easing.in(Easing.cubic),
        }),
      ),
    );

    const completeTimer = setTimeout(() => {
      onCompleteRef.current?.();
    }, TOTAL_MS);

    return () => {
      clearTimeout(completeTimer);
    };
  }, [
    direction,
    exclamationProgress,
    particleProgress,
    rotate,
    scaleX,
    scaleY,
    translateX,
    translateY,
    triggerKey,
  ]);

  const reactionStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { rotate: `${rotate.value}deg` },
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
    ],
  }));

  return (
    <Animated.View style={[styles.container, reactionStyle]}>
      {children}
      <ExclamationBubble progress={exclamationProgress} />
      {IMPACT_PARTICLES.map((particle, index) => (
        <ImpactParticle
          direction={direction}
          key={`${particle.x}-${particle.y}`}
          particle={particle}
          progress={particleProgress}
          tintIndex={index}
        />
      ))}
    </Animated.View>
  );
}

function ExclamationBubble({ progress }: { progress: SharedValue<number> }) {
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [
      { translateY: 8 - progress.value * 10 },
      { scale: 0.82 + progress.value * 0.18 },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.exclamationContainer, bubbleStyle]}
    >
      <View style={styles.exclamationBubble}>
        <Text style={styles.exclamationText}>!</Text>
        <View style={styles.exclamationTailBorder} />
        <View style={styles.exclamationTailFill} />
      </View>
    </Animated.View>
  );
}

function ImpactParticle({
  direction,
  particle,
  progress,
  tintIndex,
}: {
  direction: -1 | 1;
  particle: (typeof IMPACT_PARTICLES)[number];
  progress: SharedValue<number>;
  tintIndex: number;
}) {
  const particleStyle = useAnimatedStyle(() => {
    const value = progress.value;
    const fade = value < 0.12 ? value / 0.12 : Math.max(0, 1 - value);

    return {
      opacity: fade,
      transform: [
        { translateX: direction * particle.x * value },
        { translateY: particle.y * value },
        { scale: 0.45 + value * 1.05 },
      ],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        {
          backgroundColor: tintIndex % 2 === 0 ? '#FFFFFF' : '#CFFAFE',
          height: particle.size,
          width: particle.size,
        },
        particleStyle,
      ]}
    >
      <View style={styles.particleShine} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  particle: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.92)',
    left: '50%',
    position: 'absolute',
    top: '50%',
    zIndex: 40,
  },
  exclamationBubble: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderColor: 'rgba(255,255,255,0.7)',
    borderRadius: 24,
    borderWidth: 1,
    height: 46,
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    width: 54,
  },
  exclamationContainer: {
    left: 116,
    position: 'absolute',
    top: 8,
    zIndex: 45,
  },
  exclamationTailBorder: {
    borderLeftColor: 'transparent',
    borderLeftWidth: 8,
    borderRightColor: 'transparent',
    borderRightWidth: 8,
    borderTopColor: 'rgba(255,255,255,0.7)',
    borderTopWidth: 10,
    bottom: -10,
    height: 0,
    left: '50%',
    marginLeft: -8,
    position: 'absolute',
    width: 0,
  },
  exclamationTailFill: {
    borderLeftColor: 'transparent',
    borderLeftWidth: 7,
    borderRightColor: 'transparent',
    borderRightWidth: 7,
    borderTopColor: 'rgba(255,255,255,0.95)',
    borderTopWidth: 9,
    bottom: -8,
    height: 0,
    left: '50%',
    marginLeft: -7,
    position: 'absolute',
    width: 0,
  },
  exclamationText: {
    color: '#3F5F2C',
    fontFamily: 'Cafe24Ssurround',
    fontSize: 28,
    lineHeight: 32,
  },
  particleShine: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 999,
    height: 3,
    left: 2,
    position: 'absolute',
    top: 2,
    width: 3,
  },
});

export default BubblePopReactionAnimation;

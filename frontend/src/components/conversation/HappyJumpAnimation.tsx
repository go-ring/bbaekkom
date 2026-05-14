import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type HappyJumpAnimationProps = {
  children: ReactNode;
  triggerKey: number;
  variant?: 'conversation' | 'sprite';
};

const PREPARE_MS = 120;
const JUMP_UP_MS = 280;
const LAND_MS = 170;
const RECOVER_MS = 130;
const TOTAL_MS = (PREPARE_MS + JUMP_UP_MS + LAND_MS + RECOVER_MS) * 3 + 120;
const PARTICLE_OFFSETS = [
  { x: -150, y: -72, rotate: -20 },
  { x: -72, y: -148, rotate: -10 },
  { x: 74, y: -136, rotate: 12 },
  { x: 148, y: -48, rotate: 24 },
] as const;
const PARTICLE_COLORS = ['#C4B5FD', '#FF8FB3', '#7DD3FC', '#A7F3D0'];
const PARTICLE_LAYER_SIZE = 360;
const PARTICLE_ORIGIN_Y = PARTICLE_LAYER_SIZE / 2 - 56;
const PARTICLE_LAYER_CENTER_OFFSET_X = 34;

function HappyJumpAnimation({
  children,
  triggerKey,
  variant = 'conversation',
}: HappyJumpAnimationProps) {
  const [isJumping, setIsJumping] = useState(false);
  const translateY = useSharedValue(0);
  const rotate = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const particleProgress = useSharedValue(0);

  useEffect(() => {
    if (triggerKey <= 0) {
      return;
    }

    setIsJumping(true);

    translateY.value = 0;
    rotate.value = 0;
    scaleX.value = 1;
    scaleY.value = 1;
    particleProgress.value = 0;
    const jumpScale = variant === 'sprite' ? 0.28 : 1;

    translateY.value = withSequence(
      withTiming(8 * jumpScale, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(-150 * jumpScale, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(4 * jumpScale, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(0, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.7)),
      }),
      withTiming(6 * jumpScale, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(-118 * jumpScale, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(3 * jumpScale, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(0, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.5)),
      }),
      withTiming(5 * jumpScale, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(-90 * jumpScale, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(2 * jumpScale, {
        duration: LAND_MS,
        easing: Easing.in(Easing.quad),
      }),
      withTiming(0, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.4)),
      }),
    );
    rotate.value = withSequence(
      withTiming(-4, { duration: PREPARE_MS, easing: Easing.out(Easing.quad) }),
      withTiming(5, { duration: JUMP_UP_MS, easing: Easing.out(Easing.cubic) }),
      withTiming(-3, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(0, { duration: RECOVER_MS, easing: Easing.out(Easing.quad) }),
      withTiming(4, { duration: PREPARE_MS, easing: Easing.out(Easing.quad) }),
      withTiming(-5, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(2, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(0, { duration: RECOVER_MS, easing: Easing.out(Easing.quad) }),
      withTiming(-3, { duration: PREPARE_MS, easing: Easing.out(Easing.quad) }),
      withTiming(4, { duration: JUMP_UP_MS, easing: Easing.out(Easing.cubic) }),
      withTiming(-1, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(0, { duration: RECOVER_MS, easing: Easing.out(Easing.quad) }),
    );
    scaleX.value = withSequence(
      withTiming(1.16, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(0.9, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(1.18, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(1, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.7)),
      }),
      withTiming(1.12, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(0.94, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(1.14, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(1, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.5)),
      }),
      withTiming(1.1, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(0.96, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(1.1, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(1, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.4)),
      }),
    );
    scaleY.value = withSequence(
      withTiming(0.76, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(1.24, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(0.78, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(1, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.7)),
      }),
      withTiming(0.82, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(1.18, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(0.84, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(1, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.5)),
      }),
      withTiming(0.86, {
        duration: PREPARE_MS,
        easing: Easing.out(Easing.quad),
      }),
      withTiming(1.12, {
        duration: JUMP_UP_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(0.88, { duration: LAND_MS, easing: Easing.in(Easing.quad) }),
      withTiming(1, {
        duration: RECOVER_MS,
        easing: Easing.out(Easing.back(1.4)),
      }),
    );
    particleProgress.value = withSequence(
      withTiming(0.001, { duration: PREPARE_MS }),
      withTiming(1, {
        duration: JUMP_UP_MS + LAND_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(0, { duration: RECOVER_MS, easing: Easing.in(Easing.quad) }),
      withTiming(0.001, { duration: PREPARE_MS }),
      withTiming(1, {
        duration: JUMP_UP_MS + LAND_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(0, { duration: RECOVER_MS, easing: Easing.in(Easing.quad) }),
      withTiming(0.001, { duration: PREPARE_MS }),
      withTiming(1, {
        duration: JUMP_UP_MS + LAND_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(0, { duration: RECOVER_MS, easing: Easing.in(Easing.quad) }),
    );

    const hideTimer = setTimeout(() => {
      setIsJumping(false);
    }, TOTAL_MS);

    return () => {
      clearTimeout(hideTimer);
    };
  }, [
    particleProgress,
    rotate,
    scaleX,
    scaleY,
    translateY,
    triggerKey,
    variant,
  ]);

  const jumpStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value },
      { rotate: `${rotate.value}deg` },
      { scaleX: scaleX.value },
      { scaleY: scaleY.value },
    ],
  }));

  return (
    <View style={styles.animationRoot}>
      <Animated.View
        style={[styles.animationContainer, isJumping ? jumpStyle : null]}
      >
        {isJumping && variant !== 'sprite' ? (
          <HappyJumpParticles progress={particleProgress} />
        ) : null}
        <View>{children}</View>
      </Animated.View>
    </View>
  );
}

function HappyJumpParticles({ progress }: { progress: SharedValue<number> }) {
  return (
    <View pointerEvents="none" style={styles.particleLayer}>
      {PARTICLE_OFFSETS.map((particle, index) => (
        <HappyJumpParticle
          index={index}
          key={index}
          particle={particle}
          progress={progress}
        />
      ))}
    </View>
  );
}

function HappyJumpParticle({
  index,
  particle,
  progress,
}: {
  index: number;
  particle: (typeof PARTICLE_OFFSETS)[number];
  progress: SharedValue<number>;
}) {
  const color = PARTICLE_COLORS[index % PARTICLE_COLORS.length];

  const particleStyle = useAnimatedStyle(() => {
    const progressValue = progress.value;

    return {
      opacity: progressValue <= 0.01 ? 0 : 1,
      transform: [
        { translateX: particle.x * progressValue },
        { translateY: particle.y * progressValue },
        { scale: 1.05 + progressValue * 1.2 },
        { rotate: `${particle.rotate * progressValue}deg` },
      ],
    };
  });

  return (
    <Animated.View style={[styles.particle, particleStyle]}>
      <View style={[styles.heartShape, { backgroundColor: color }]}>
        <View
          style={[
            styles.heartLobe,
            styles.heartLeftLobe,
            { backgroundColor: color },
          ]}
        />
        <View
          style={[
            styles.heartLobe,
            styles.heartRightLobe,
            { backgroundColor: color },
          ]}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  animationRoot: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  animationContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  particleLayer: {
    height: PARTICLE_LAYER_SIZE,
    left: '50%',
    marginLeft: -PARTICLE_LAYER_SIZE / 2 + PARTICLE_LAYER_CENTER_OFFSET_X,
    marginTop: -PARTICLE_LAYER_SIZE / 2,
    overflow: 'visible',
    position: 'absolute',
    top: '50%',
    width: PARTICLE_LAYER_SIZE,
    zIndex: 20,
  },
  particle: {
    alignItems: 'center',
    height: 34,
    justifyContent: 'center',
    left: PARTICLE_LAYER_SIZE / 2 - 17,
    position: 'absolute',
    top: PARTICLE_ORIGIN_Y - 17,
    width: 34,
  },
  heartShape: {
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    height: 22,
    position: 'relative',
    transform: [{ rotate: '45deg' }],
    width: 22,
  },
  heartLobe: {
    borderRadius: 11,
    height: 22,
    position: 'absolute',
    width: 22,
  },
  heartLeftLobe: {
    left: -11,
    top: 0,
  },
  heartRightLobe: {
    left: 0,
    top: -11,
  },
});

export default HappyJumpAnimation;

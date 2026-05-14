import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const ENTER_MS = 160;
const EXIT_MS = 160;
const RING_LOOP_MS = 1180;
const SIGNAL_LOOP_MS = 760;
const FIELD_SIZE = 320;
const RING_BASE_SIZE = 210;
const RING_EXPAND_SIZE = 94;

type ListeningEarAnimationProps = {
  isListening: boolean;
};

type RingMark = {
  delay: number;
};

type SignalLine = {
  delay: number;
  rotate: number;
  width: number;
  x: number;
  y: number;
};

const RING_MARKS: RingMark[] = [{ delay: 0 }, { delay: 320 }, { delay: 640 }];

const SIGNAL_LINES: SignalLine[] = [
  { delay: 0, rotate: -22, width: 36, x: 252, y: 104 },
  { delay: 120, rotate: 0, width: 42, x: 262, y: 145 },
  { delay: 240, rotate: 22, width: 36, x: 252, y: 186 },
];

function ListeningEarAnimation({ isListening }: ListeningEarAnimationProps) {
  const opacity = useSharedValue(0);
  const ringProgress = useSharedValue(0);
  const signalProgress = useSharedValue(0);

  useEffect(() => {
    if (isListening) {
      opacity.value = withTiming(1, {
        duration: ENTER_MS,
        easing: Easing.out(Easing.cubic),
      });
      ringProgress.value = withRepeat(
        withTiming(1, {
          duration: RING_LOOP_MS,
          easing: Easing.out(Easing.cubic),
        }),
        -1,
        false,
      );
      signalProgress.value = withDelay(
        80,
        withRepeat(
          withTiming(1, {
            duration: SIGNAL_LOOP_MS,
            easing: Easing.inOut(Easing.sin),
          }),
          -1,
          false,
        ),
      );
    } else {
      cancelAnimation(ringProgress);
      cancelAnimation(signalProgress);
      opacity.value = withTiming(0, {
        duration: EXIT_MS,
        easing: Easing.in(Easing.cubic),
      });
      ringProgress.value = withTiming(0, { duration: EXIT_MS });
      signalProgress.value = withTiming(0, { duration: EXIT_MS });
    }
  }, [isListening, opacity, ringProgress, signalProgress]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.container, containerStyle]}
    >
      {RING_MARKS.map((ring) => (
        <ListeningRing key={ring.delay} progress={ringProgress} ring={ring} />
      ))}
      {SIGNAL_LINES.map((line) => (
        <SignalLineMark
          key={`${line.x}-${line.y}`}
          line={line}
          progress={signalProgress}
        />
      ))}
    </Animated.View>
  );
}

function ListeningRing({
  progress,
  ring,
}: {
  progress: SharedValue<number>;
  ring: RingMark;
}) {
  const ringStyle = useAnimatedStyle(() => {
    const localProgress =
      ((progress.value * RING_LOOP_MS - ring.delay + RING_LOOP_MS) %
        RING_LOOP_MS) /
      RING_LOOP_MS;
    const size = RING_BASE_SIZE + RING_EXPAND_SIZE * localProgress;
    const offset = (FIELD_SIZE - size) / 2;

    return {
      borderRadius: size / 2,
      height: size,
      left: offset,
      opacity: Math.max(0, 0.48 - localProgress * 0.48),
      top: offset,
      width: size,
    };
  });

  return <Animated.View style={[styles.ring, ringStyle]} />;
}

function SignalLineMark({
  line,
  progress,
}: {
  line: SignalLine;
  progress: SharedValue<number>;
}) {
  const lineStyle = useAnimatedStyle(() => {
    const localProgress =
      ((progress.value * SIGNAL_LOOP_MS - line.delay + SIGNAL_LOOP_MS) %
        SIGNAL_LOOP_MS) /
      SIGNAL_LOOP_MS;
    const pulse =
      localProgress < 0.5
        ? localProgress / 0.5
        : 1 - (localProgress - 0.5) / 0.5;

    return {
      opacity: 0.5 + pulse * 0.5,
      transform: [
        { rotate: `${line.rotate}deg` },
        { translateX: pulse * 4 },
        { scaleX: 0.82 + pulse * 0.22 },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.signalLine,
        {
          left: line.x,
          top: line.y,
          width: line.width,
        },
        lineStyle,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    bottom: 0,
    height: FIELD_SIZE,
    left: 0,
    overflow: 'visible',
    position: 'absolute',
    right: 0,
    top: 0,
    width: FIELD_SIZE,
    zIndex: 18,
  },
  ring: {
    borderColor: 'rgba(56, 189, 248, 0.86)',
    borderWidth: 4,
    position: 'absolute',
  },
  signalLine: {
    backgroundColor: '#38BDF8',
    borderColor: 'rgba(255, 255, 255, 0.72)',
    borderRadius: 999,
    borderWidth: 1,
    height: 8,
    position: 'absolute',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.32,
    shadowRadius: 3,
  },
});

export default ListeningEarAnimation;

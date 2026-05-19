import React, { useEffect } from 'react';
import { Image, type ImageSourcePropType, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const FINGER_ASSET = require('../../assets/conversation/thinking_finger.png') as ImageSourcePropType;

const ENTER_MS = 280;
const EXIT_MS = 200;
const DOT_BOUNCE_MS = 380;
const DOT_STAGGER_MS = 140;
const FINGER_WIDTH = 80;
const FINGER_HEIGHT = 80;
const BUBBLE_WIDTH = 112;
const BUBBLE_HEIGHT = 54;
const DOT_SIZE = 9;

type ThinkingAnimationProps = {
  isThinking: boolean;
};

function ThinkingAnimation({ isThinking }: ThinkingAnimationProps) {
  const bubbleOpacity = useSharedValue(0);
  const bubbleScale = useSharedValue(0.5);
  const fingerOpacity = useSharedValue(0);
  const fingerPhase = useSharedValue(0);
  const dot1Y = useSharedValue(0);
  const dot2Y = useSharedValue(0);
  const dot3Y = useSharedValue(0);

  useEffect(() => {
    if (isThinking) {
      bubbleOpacity.value = withTiming(1, { duration: ENTER_MS });
      bubbleScale.value = withSpring(1, { damping: 14, stiffness: 160 });

      fingerOpacity.value = withTiming(1, { duration: ENTER_MS });
      // 단일 phase 값으로 x·rotate 동시 구동 — reverse:true로 전환점에서 끊김 없음
      fingerPhase.value = withRepeat(
        withTiming(1, { duration: 380, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );

      const makeDotBounce = () =>
        withRepeat(
          withSequence(
            withTiming(-7, {
              duration: DOT_BOUNCE_MS,
              easing: Easing.out(Easing.quad),
            }),
            withTiming(0, {
              duration: DOT_BOUNCE_MS,
              easing: Easing.in(Easing.quad),
            }),
          ),
          -1,
          false,
        );

      dot1Y.value = makeDotBounce();
      dot2Y.value = withDelay(DOT_STAGGER_MS, makeDotBounce());
      dot3Y.value = withDelay(DOT_STAGGER_MS * 2, makeDotBounce());
    } else {
      cancelAnimation(fingerPhase);
      cancelAnimation(dot1Y);
      cancelAnimation(dot2Y);
      cancelAnimation(dot3Y);

      bubbleOpacity.value = withTiming(0, { duration: EXIT_MS });
      bubbleScale.value = withTiming(0.5, { duration: EXIT_MS });
      fingerOpacity.value = withTiming(0, { duration: EXIT_MS });
      fingerPhase.value = withTiming(0, { duration: EXIT_MS });
      dot1Y.value = withTiming(0, { duration: EXIT_MS * 0.6 });
      dot2Y.value = withTiming(0, { duration: EXIT_MS * 0.6 });
      dot3Y.value = withTiming(0, { duration: EXIT_MS * 0.6 });
    }
  }, [
    isThinking,
    bubbleOpacity,
    bubbleScale,
    fingerOpacity,
    fingerPhase,
    dot1Y,
    dot2Y,
    dot3Y,
  ]);

  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: bubbleOpacity.value,
    transform: [{ scale: bubbleScale.value }],
  }));

  const fingerStyle = useAnimatedStyle(() => ({
    opacity: fingerOpacity.value,
    transform: [
      { translateX: interpolate(fingerPhase.value, [0, 1], [-5, 7]) },
      { rotate: `${interpolate(fingerPhase.value, [0, 1], [-8, 12])}deg` },
    ],
  }));

  const dot1Style = useAnimatedStyle(() => ({
    transform: [{ translateY: dot1Y.value }],
  }));
  const dot2Style = useAnimatedStyle(() => ({
    transform: [{ translateY: dot2Y.value }],
  }));
  const dot3Style = useAnimatedStyle(() => ({
    transform: [{ translateY: dot3Y.value }],
  }));

  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
    >
      {/* 생각 말풍선 */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: -BUBBLE_HEIGHT - 16,
            right: 16,
            width: BUBBLE_WIDTH,
            height: BUBBLE_HEIGHT,
            backgroundColor: 'white',
            borderRadius: 22,
            borderWidth: 2,
            borderColor: '#E0E0E0',
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 8,
            shadowColor: '#000',
            shadowOpacity: 0.08,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 2 },
            elevation: 3,
          },
          bubbleStyle,
        ]}
      >
        {/* 연결 원 */}
        <View
          style={{
            position: 'absolute',
            bottom: -13,
            left: 28,
            width: 11,
            height: 11,
            borderRadius: 6,
            backgroundColor: 'white',
            borderWidth: 2,
            borderColor: '#E0E0E0',
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: -22,
            left: 18,
            width: 7,
            height: 7,
            borderRadius: 4,
            backgroundColor: 'white',
            borderWidth: 2,
            borderColor: '#E0E0E0',
          }}
        />

        {/* 점 3개 */}
        <Animated.View
          style={[
            {
              width: DOT_SIZE,
              height: DOT_SIZE,
              borderRadius: DOT_SIZE / 2,
              backgroundColor: '#ADADAD',
            },
            dot1Style,
          ]}
        />
        <Animated.View
          style={[
            {
              width: DOT_SIZE,
              height: DOT_SIZE,
              borderRadius: DOT_SIZE / 2,
              backgroundColor: '#ADADAD',
            },
            dot2Style,
          ]}
        />
        <Animated.View
          style={[
            {
              width: DOT_SIZE,
              height: DOT_SIZE,
              borderRadius: DOT_SIZE / 2,
              backgroundColor: '#ADADAD',
            },
            dot3Style,
          ]}
        />
      </Animated.View>

      {/* 손가락 (머리 긁기) */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 36,
            right: -8,
          },
          fingerStyle,
        ]}
      >
        <Image
          source={FINGER_ASSET}
          style={{ width: FINGER_WIDTH, height: FINGER_HEIGHT }}
          resizeMode="contain"
        />
      </Animated.View>
    </View>
  );
}

export default ThinkingAnimation;

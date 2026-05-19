import { useEffect, useState } from 'react';
import { type ImageSourcePropType, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type GreetingHandAnimationProps = {
  placement?: 'conversation' | 'sprite';
  triggerKey: number;
};

const HAND_ASSET = require('../../assets/conversation/wave_hand.png') as ImageSourcePropType;
const SMOKE_ASSET = require('../../assets/conversation/pop_smoke.png') as ImageSourcePropType;

const APPEAR_MS = 220;
const WAVE_MS = 150;
const HAND_POP_DELAY_MS = 260;
const EXIT_DELAY_MS = 1900;
const EXIT_MS = 180;
const TOTAL_MS = 3050;
const BASE_HAND_ROTATE = 24;

function GreetingHandAnimation({
  placement = 'conversation',
  triggerKey,
}: GreetingHandAnimationProps) {
  const [isVisible, setIsVisible] = useState(false);
  const handOpacity = useSharedValue(0);
  const handScale = useSharedValue(0.08);
  const handRotate = useSharedValue(BASE_HAND_ROTATE);
  const handTranslateX = useSharedValue(0);
  const handTranslateY = useSharedValue(18);
  const smokeOpacity = useSharedValue(0);
  const smokeScale = useSharedValue(0.05);

  useEffect(() => {
    if (triggerKey <= 0) {
      return;
    }

    setIsVisible(true);

    handOpacity.value = 0;
    handScale.value = 0.08;
    handRotate.value = BASE_HAND_ROTATE;
    handTranslateX.value = 0;
    handTranslateY.value = 18;
    smokeOpacity.value = 0;
    smokeScale.value = 0.05;

    handOpacity.value = withSequence(
      withDelay(
        HAND_POP_DELAY_MS,
        withTiming(1, {
          duration: APPEAR_MS,
          easing: Easing.out(Easing.cubic),
        }),
      ),
      withDelay(
        EXIT_DELAY_MS,
        withTiming(0, { duration: EXIT_MS, easing: Easing.in(Easing.cubic) }),
      ),
    );
    handScale.value = withSequence(
      withDelay(
        HAND_POP_DELAY_MS,
        withSequence(
          withTiming(1.3, {
            duration: APPEAR_MS,
            easing: Easing.out(Easing.back(2.6)),
          }),
          withTiming(1, { duration: 130 }),
        ),
      ),
      withDelay(
        EXIT_DELAY_MS,
        withTiming(0.1, {
          duration: EXIT_MS,
          easing: Easing.in(Easing.back(1.8)),
        }),
      ),
    );
    handRotate.value = withDelay(
      HAND_POP_DELAY_MS + APPEAR_MS,
      withRepeat(
        withSequence(
          withTiming(BASE_HAND_ROTATE - 18, { duration: WAVE_MS, easing: Easing.inOut(Easing.sin) }),
          withTiming(BASE_HAND_ROTATE + 16, { duration: WAVE_MS, easing: Easing.inOut(Easing.sin) }),
          withTiming(BASE_HAND_ROTATE - 14, { duration: WAVE_MS, easing: Easing.inOut(Easing.sin) }),
          withTiming(BASE_HAND_ROTATE + 12, { duration: WAVE_MS, easing: Easing.inOut(Easing.sin) }),
          withTiming(BASE_HAND_ROTATE - 6, { duration: WAVE_MS, easing: Easing.inOut(Easing.sin) }),
          withTiming(BASE_HAND_ROTATE, { duration: WAVE_MS, easing: Easing.out(Easing.sin) }),
        ),
        2,
        false,
      ),
    );
    handTranslateX.value = withDelay(
      HAND_POP_DELAY_MS + APPEAR_MS,
      withRepeat(
        withSequence(
          withTiming(-5, { duration: WAVE_MS }),
          withTiming(5, { duration: WAVE_MS }),
          withTiming(-4, { duration: WAVE_MS }),
          withTiming(4, { duration: WAVE_MS }),
          withTiming(-2, { duration: WAVE_MS }),
          withTiming(0, { duration: WAVE_MS }),
        ),
        2,
        false,
      ),
    );
    handTranslateY.value = withSequence(
      withDelay(
        HAND_POP_DELAY_MS,
        withTiming(0, { duration: APPEAR_MS, easing: Easing.out(Easing.back(2)) }),
      ),
      withDelay(
        EXIT_DELAY_MS,
        withTiming(16, { duration: EXIT_MS, easing: Easing.in(Easing.cubic) }),
      ),
    );
    smokeOpacity.value = withSequence(
      withTiming(1, { duration: 80 }),
      withDelay(
        HAND_POP_DELAY_MS - 40,
        withTiming(0, { duration: 500, easing: Easing.out(Easing.quad) }),
      ),
    );
    smokeScale.value = withSequence(
      withTiming(1.48, {
        duration: HAND_POP_DELAY_MS + 120,
        easing: Easing.out(Easing.quad),
      }),
    );

    const hideTimer = setTimeout(() => {
      setIsVisible(false);
    }, TOTAL_MS);

    return () => {
      clearTimeout(hideTimer);
    };
  }, [
    handOpacity,
    handRotate,
    handScale,
    handTranslateX,
    handTranslateY,
    smokeOpacity,
    smokeScale,
    triggerKey,
  ]);

  const handStyle = useAnimatedStyle(() => ({
    opacity: handOpacity.value,
    transform: [
      { translateX: handTranslateX.value },
      { translateY: handTranslateY.value },
      { scale: handScale.value },
    ],
  }));

  const handWaveStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${handRotate.value}deg` }],
    transformOrigin: '50% 92%',
  }));

  const smokeStyle = useAnimatedStyle(() => ({
    opacity: smokeOpacity.value,
    transform: [{ translateX: 10 }, { translateY: 15 }, { scale: smokeScale.value }],
  }));

  if (!isVisible) {
    return null;
  }

  return (
    <View
      pointerEvents="none"
      className={
        placement === 'sprite'
          ? 'absolute -right-4 -top-3 h-16 w-16 items-center justify-center'
          : 'absolute -right-8 top-6 h-48 w-48 items-center justify-center'
      }
    >
      <Animated.Image
        className={
          placement === 'sprite' ? 'absolute h-16 w-16' : 'absolute h-48 w-48'
        }
        resizeMode="contain"
        source={SMOKE_ASSET}
        style={smokeStyle}
      />
      <Animated.View
        className={
          placement === 'sprite'
            ? 'h-14 w-14 items-center justify-end'
            : 'h-44 w-44 items-center justify-end'
        }
        style={handStyle}
      >
        <Animated.View
          className={placement === 'sprite' ? 'h-10 w-10' : 'h-32 w-32'}
          style={handWaveStyle}
        >
          <Animated.Image
            className={placement === 'sprite' ? 'h-10 w-10' : 'h-32 w-32'}
            resizeMode="contain"
            source={HAND_ASSET}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

export default GreetingHandAnimation;

import { useEffect, type ReactNode } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

function PlazaWiggleAnimation({
  children,
  triggerKey,
}: {
  children: ReactNode;
  triggerKey: number;
}) {
  const rotate = useSharedValue(0);
  const scaleX = useSharedValue(1);

  useEffect(() => {
    if (triggerKey <= 0) {
      return;
    }

    rotate.value = withSequence(
      withTiming(-5, { duration: 120, easing: Easing.inOut(Easing.sin) }),
      withTiming(5, { duration: 120, easing: Easing.inOut(Easing.sin) }),
      withTiming(-3, { duration: 100, easing: Easing.inOut(Easing.sin) }),
      withTiming(3, { duration: 100, easing: Easing.inOut(Easing.sin) }),
      withTiming(0, { duration: 120, easing: Easing.out(Easing.sin) }),
    );
    scaleX.value = withSequence(
      withTiming(1.1, { duration: 120, easing: Easing.out(Easing.quad) }),
      withTiming(0.94, { duration: 120, easing: Easing.inOut(Easing.quad) }),
      withTiming(1.05, { duration: 100, easing: Easing.inOut(Easing.quad) }),
      withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }),
    );
  }, [rotate, scaleX, triggerKey]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotate.value}deg` }, { scaleX: scaleX.value }],
  }));

  return <Animated.View style={animatedStyle}>{children}</Animated.View>;
}

export default PlazaWiggleAnimation;

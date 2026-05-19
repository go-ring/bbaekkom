import { useEffect, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

function PlazaSurpriseAnimation({
  children,
  triggerKey,
}: {
  children: ReactNode;
  triggerKey: number;
}) {
  const iconOpacity = useSharedValue(0);
  const iconScale = useSharedValue(0.4);
  const iconTranslateY = useSharedValue(10);
  const bodyScale = useSharedValue(1);

  useEffect(() => {
    if (triggerKey <= 0) {
      return;
    }

    iconOpacity.value = withSequence(
      withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }),
      withDelay(720, withTiming(0, { duration: 160 })),
    );
    iconScale.value = withSequence(
      withTiming(1.15, { duration: 170, easing: Easing.out(Easing.back(2)) }),
      withTiming(1, { duration: 120 }),
      withDelay(660, withTiming(0.5, { duration: 160 })),
    );
    iconTranslateY.value = withSequence(
      withTiming(-8, { duration: 180, easing: Easing.out(Easing.quad) }),
      withDelay(680, withTiming(-14, { duration: 160 })),
    );
    bodyScale.value = withSequence(
      withTiming(1.12, { duration: 120, easing: Easing.out(Easing.quad) }),
      withTiming(0.96, { duration: 120, easing: Easing.inOut(Easing.quad) }),
      withTiming(1, { duration: 140, easing: Easing.out(Easing.quad) }),
    );
  }, [bodyScale, iconOpacity, iconScale, iconTranslateY, triggerKey]);

  const iconStyle = useAnimatedStyle(() => ({
    opacity: iconOpacity.value,
    transform: [
      { translateY: iconTranslateY.value },
      { scale: iconScale.value },
    ],
  }));
  const bodyStyle = useAnimatedStyle(() => ({
    transform: [{ scale: bodyScale.value }],
  }));

  return (
    <View>
      <Animated.View style={bodyStyle}>{children}</Animated.View>
      <Animated.View
        className="absolute -right-2 -top-4 rounded-full bg-white/95 px-2 py-1 shadow-sm"
        pointerEvents="none"
        style={iconStyle}
      >
        <Text className="font-cafe text-sm text-[#3F5F2C]">!</Text>
      </Animated.View>
    </View>
  );
}

export default PlazaSurpriseAnimation;

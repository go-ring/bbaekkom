import React, { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  interpolateColor,
} from 'react-native-reanimated';
import type { SettingToggleProps } from '../../types/mypage';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function SettingToggle({ value, onValueChange }: SettingToggleProps) {
  const translateX = useSharedValue(value ? 22 : 0);
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    translateX.value = withSpring(value ? 22 : 0, {
      damping: 15,
      stiffness: 150,
    });
    progress.value = withSpring(value ? 1 : 0);
  }, [value, translateX, progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      ['#EBEBEB', '#FFDC13'], // bg-background-gray to primary
    ),
  }));

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <AnimatedPressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      className="h-8 w-14 justify-center rounded-full px-1 shadow-sm"
      onPress={() => onValueChange(!value)}
      style={animatedStyle}
    >
      <Animated.View
        className="h-6 w-6 rounded-full bg-white shadow-sm"
        style={knobStyle}
      />
    </AnimatedPressable>
  );
}

export default SettingToggle;

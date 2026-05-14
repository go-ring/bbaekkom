import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import type { MyPageMenuItemProps } from '../../types/mypage';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

function MyPageMenuItem({
  label,
  onPress,
  showChevron = false,
  destructive = false,
}: MyPageMenuItemProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.97, { damping: 10, stiffness: 200 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 10, stiffness: 200 });
  };

  return (
    <View>
      <AnimatedPressable
        accessibilityRole={onPress ? 'button' : undefined}
        className="min-h-16 flex-row items-center justify-between bg-white px-8 py-5 active:bg-zinc-50/50"
        disabled={!onPress}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={animatedStyle}
      >
        <Text
          className={`font-cafe text-base ${
            destructive ? 'text-error' : 'text-black'
          }`}
        >
          {label}
        </Text>
        <View className="flex-row items-center">
          {showChevron ? (
            <Text className="font-cafe text-2xl leading-7 text-black/30">
              〉
            </Text>
          ) : null}
        </View>
      </AnimatedPressable>
    </View>
  );
}

export default MyPageMenuItem;

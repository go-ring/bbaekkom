import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

type ConversationErrorReactionProps = {
  message: string;
  triggerKey: number;
};

const ENTER_MS = 180;
const DISPLAY_MS = 2600;
const EXIT_MS = 160;
const TOTAL_MS = ENTER_MS + DISPLAY_MS + EXIT_MS;

function ConversationErrorReaction({
  message,
  triggerKey,
}: ConversationErrorReactionProps) {
  const [isVisible, setIsVisible] = useState(false);
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(8);
  const scale = useSharedValue(0.96);

  useEffect(() => {
    if (triggerKey <= 0) {
      setIsVisible(false);
      return;
    }

    setIsVisible(true);
    opacity.value = 0;
    translateY.value = 8;
    scale.value = 0.96;

    opacity.value = withSequence(
      withTiming(1, {
        duration: ENTER_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withDelay(
        DISPLAY_MS,
        withTiming(0, {
          duration: EXIT_MS,
          easing: Easing.in(Easing.cubic),
        }),
      ),
    );
    translateY.value = withSequence(
      withTiming(0, {
        duration: ENTER_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withDelay(
        DISPLAY_MS,
        withTiming(8, {
          duration: EXIT_MS,
          easing: Easing.in(Easing.cubic),
        }),
      ),
    );
    scale.value = withSequence(
      withTiming(1, {
        duration: ENTER_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withDelay(
        DISPLAY_MS,
        withTiming(0.98, {
          duration: EXIT_MS,
          easing: Easing.in(Easing.cubic),
        }),
      ),
    );

    const hideTimer = setTimeout(() => {
      setIsVisible(false);
    }, TOTAL_MS);

    return () => {
      clearTimeout(hideTimer);
    };
  }, [opacity, scale, translateY, triggerKey]);

  const reactionStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  if (!isVisible) {
    return null;
  }

  return (
    <Animated.View
      className="z-30 items-center"
      pointerEvents="none"
      style={[styles.container, reactionStyle]}
    >
      <View className="rounded-3xl border border-white/70 bg-white/95 px-5 py-3 shadow-sm">
        <Text className="text-center font-cafe text-lg leading-6 text-[#3F5F2C]">
          {message}
        </Text>
        <View style={styles.bubbleTailBorder} />
        <View style={styles.bubbleTailFill} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    left: 38,
    position: 'absolute',
    right: 38,
    top: -12,
    zIndex: 30,
  },
  bubbleTailBorder: {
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
  bubbleTailFill: {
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
});

export default ConversationErrorReaction;

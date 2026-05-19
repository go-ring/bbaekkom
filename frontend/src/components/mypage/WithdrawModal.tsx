import React, { useState, useEffect } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import type { WithdrawModalProps } from '../../types/mypage';

function WithdrawModal({
  visible,
  isDeleting,
  onClose,
  onConfirm,
}: WithdrawModalProps) {
  const [shouldRender, setShouldRender] = useState(visible);

  const translateY = useSharedValue(600);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      opacity.value = withTiming(1, { duration: 220 });
      translateY.value = withTiming(0, {
        duration: 260,
        easing: Easing.out(Easing.cubic),
      });
    } else {
      opacity.value = withTiming(0, { duration: 180 });
      translateY.value = withTiming(600, {
        duration: 200,
        easing: Easing.in(Easing.quad),
      });

      const timeoutId = setTimeout(() => {
        setShouldRender(false);
      }, 210);

      return () => clearTimeout(timeoutId);
    }
  }, [visible, opacity, translateY]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Modal onRequestClose={onClose} transparent visible={shouldRender}>
      <View className="flex-1 justify-end">
        <Animated.View
          className="absolute inset-0 bg-black/40"
          style={backdropStyle}
        >
          <Pressable className="flex-1" onPress={onClose} />
        </Animated.View>

        <Animated.View
          className="rounded-t-[40px] bg-white px-6 pb-12 pt-4 shadow-2xl"
          style={sheetStyle}
        >
          {/* Handle */}
          <View className="mb-8 items-center">
            <View className="h-1.5 w-12 rounded-full bg-zinc-200" />
          </View>

          {/* Sad Character Peeking (Decorative) */}
          {/* <View className="absolute -top-12 left-10 flex-row items-end">
            <View className="h-14 w-14 overflow-hidden rounded-full border-4 border-white bg-zinc-400 shadow-sm">
              <View className="absolute bottom-1 right-2 -rotate-6 flex-row items-end">
                <View className="h-5 w-5 items-center justify-end rounded-full bg-white pb-0.5 shadow-sm">
                  <View className="mb-1 h-0.5 w-2 rounded-full bg-zinc-900" />
                </View>
                <View className="-ml-1.5 h-5 w-5 items-center justify-end rounded-full bg-white pb-1 shadow-sm">
                  <View className="mb-0.5 h-0.5 w-2 rounded-full bg-zinc-900" />
                </View>
              </View>
            </View>
          </View> */}

          <View className="rounded-[40px] bg-white px-2">
            <View className="items-center p-6">
              <Text className="text-center font-cafe text-2xl text-black">
                정말 탈퇴하시겠습니까?
              </Text>
              <Text className="mt-3 text-center font-cafe text-base leading-6 text-black/40">
                회원 탈퇴 시 모든 프로필 정보와 기록이{'\n'}
                삭제되며 다시 복구할 수 없어요.
              </Text>
            </View>

            <View className="mt-6 gap-3">
              <Pressable
                accessibilityRole="button"
                className={`font-lg items-center rounded-full bg-error py-5 shadow-sm ${isDeleting ? 'opacity-50' : ''}`}
                onPress={onConfirm}
                disabled={isDeleting}
              >
                <Text className="font-cafe text-lg text-white">
                  {isDeleting ? '탈퇴 처리 중...' : '네, 탈퇴할게요'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                className="items-center rounded-full border border-black/5 bg-background-gray py-5"
                onPress={onClose}
              >
                <Text className="font-cafe text-lg text-black/60">
                  아니요, 계속 이용할게요
                </Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

export default WithdrawModal;

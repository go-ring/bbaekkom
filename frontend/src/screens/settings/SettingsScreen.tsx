import React, { useEffect, useState } from 'react';
import axios from 'axios';
import DetailHeader from '../../components/common/DetailHeader';
import { Alert, Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import type { ApiResponse } from '../../api/api';
import BackgroundMusicVolumeControl from '../../components/mypage/BackgroundMusicVolumeControl';
import MyPageMenuItem from '../../components/mypage/MyPageMenuItem';
import PinEditModal from '../../components/mypage/PinEditModal';
import SettingToggle from '../../components/mypage/SettingToggle';
import WithdrawModal from '../../components/mypage/WithdrawModal';
import { useNotificationSettings } from '../../hooks/mypage/useNotificationSettings';
import { useTogglePushNotification } from '../../hooks/mypage/useTogglePushNotification';
import { useUpdatePin } from '../../hooks/mypage/useUpdatePin';
import { useVerifyPin } from '../../hooks/mypage/useVerifyPin';
import { useWithdrawAccount } from '../../hooks/mypage/useWithdrawAccount';
import { useAudioSettingsStore } from '../../store/useAudioSettingsStore';
import { usePinModalStore } from '../../store/usePinModalStore';
import type {
  SettingsScreenProps,
  SettingsSectionProps,
} from '../../types/mypage';

function SettingsScreen({ navigate }: SettingsScreenProps) {
  const [isWithdrawModalVisible, setIsWithdrawModalVisible] = useState(false);
  const openPinModalStore = usePinModalStore((state) => state.open);
  const closePinModalStore = usePinModalStore((state) => state.close);
  const setPinModalErrorMessage = usePinModalStore(
    (state) => state.setErrorMessage,
  );
  const backgroundMusicVolume = useAudioSettingsStore(
    (state) => state.backgroundMusicVolume,
  );
  const backgroundMusicEnabled = useAudioSettingsStore(
    (state) => state.backgroundMusicEnabled,
  );
  const setBackgroundMusicEnabled = useAudioSettingsStore(
    (state) => state.setBackgroundMusicEnabled,
  );
  const setBackgroundMusicVolume = useAudioSettingsStore(
    (state) => state.setBackgroundMusicVolume,
  );

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(15);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 500 });
    translateY.value = withTiming(0, {
      duration: 500,
      easing: Easing.out(Easing.quad),
    });
  }, [opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const notificationSettingsQuery = useNotificationSettings();
  const togglePushNotificationMutation = useTogglePushNotification();
  const verifyPinMutation = useVerifyPin();
  const pinMutation = useUpdatePin();
  const withdrawMutation = useWithdrawAccount();

  const isNotificationEnabled =
    notificationSettingsQuery.data?.isPushEnabled ?? false;

  const handleToggleNotification = () => {
    if (
      notificationSettingsQuery.isLoading ||
      togglePushNotificationMutation.isPending
    ) {
      return;
    }

    togglePushNotificationMutation.mutate(undefined, {
      onError: (error) => {
        Alert.alert(
          '오류',
          getApiErrorMessage(error, '알림 설정을 변경하지 못했어요.'),
        );
      },
    });
  };

  const handleWithdrawSuccess = () => {
    setIsWithdrawModalVisible(false);
    Alert.alert('알림', '회원 탈퇴가 완료되었습니다.', [
      { text: '확인', onPress: () => navigate('Login') },
    ]);
  };

  const handleWithdrawError = (error: unknown) => {
    Alert.alert(
      '오류',
      getApiErrorMessage(error, '탈퇴 처리 중 오류가 발생했습니다.'),
    );
  };

  const openPinModal = () => {
    verifyPinMutation.reset();
    pinMutation.reset();
    openPinModalStore();
  };

  const handleVerifyPin = async (currentPin: string) => {
    await verifyPinMutation.mutateAsync({ pin: currentPin });
  };

  const handleSubmitPin = (nextPin: string) =>
    pinMutation.mutateAsync(
      { nextPin },
      {
        onSuccess: () => {
          setPinModalErrorMessage(null);
          closePinModalStore();
        },
      },
    );

  const handleConfirmWithdraw = async () => {
    try {
      await withdrawMutation.mutateAsync(undefined, {
        onSuccess: handleWithdrawSuccess,
        onError: handleWithdrawError,
      });
    } catch {
      // The mutation callback displays the API error message.
    }
  };

  useEffect(() => {
    if (!verifyPinMutation.isError) {
      return;
    }

    setPinModalErrorMessage(
      getApiErrorMessage(
        verifyPinMutation.error,
        '현재 PIN이 일치하지 않아요.',
      ),
    );
  }, [
    setPinModalErrorMessage,
    verifyPinMutation.error,
    verifyPinMutation.isError,
  ]);

  useEffect(() => {
    if (!pinMutation.isError) {
      return;
    }

    setPinModalErrorMessage(
      getApiErrorMessage(pinMutation.error, 'PIN 번호를 수정하지 못했어요.'),
    );
  }, [pinMutation.error, pinMutation.isError, setPinModalErrorMessage]);

  useEffect(() => {
    if (!notificationSettingsQuery.isError) {
      return;
    }

    Alert.alert(
      '오류',
      getApiErrorMessage(
        notificationSettingsQuery.error,
        '알림 설정을 불러오지 못했어요.',
      ),
    );
  }, [notificationSettingsQuery.error, notificationSettingsQuery.isError]);

  return (
    <View className="flex-1 bg-background-base">
      <DetailHeader title="설정" onBack={() => navigate('Profile')} />

      <Animated.ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        style={animatedStyle}
      >
        <SettingsSection title="알림">
          <View className="min-h-16 flex-row items-center justify-between bg-white px-8 py-5">
            <Text className="font-cafe text-base text-black">앱 알림</Text>
            <SettingToggle
              value={isNotificationEnabled}
              onValueChange={handleToggleNotification}
            />
          </View>
        </SettingsSection>

        <SettingsSection title="사운드">
          <View className="min-h-16 flex-row items-center justify-between bg-white px-8 py-5">
            <Text className="font-bold text-lg text-black">배경음악</Text>
            <SettingToggle
              value={backgroundMusicEnabled}
              onValueChange={setBackgroundMusicEnabled}
            />
          </View>
          <BackgroundMusicVolumeControl
            disabled={!backgroundMusicEnabled}
            value={backgroundMusicVolume}
            onChange={setBackgroundMusicVolume}
          />
        </SettingsSection>

        <SettingsSection title="계정 관리">
          <MyPageMenuItem
            label="PIN 번호 수정"
            onPress={openPinModal}
            showChevron
          />
          <MyPageMenuItem
            label="회원 탈퇴"
            onPress={() => setIsWithdrawModalVisible(true)}
            destructive
            showChevron
          />
        </SettingsSection>

        <SettingsSection title="서비스 정보">
          <View className="min-h-16 flex-row items-center justify-between bg-white px-8 py-5">
            <Text className="font-cafe text-base text-black">앱 버전</Text>
            <Text className="font-cafe text-base text-black/40">v 1.0.0</Text>
          </View>
        </SettingsSection>

        <View className="h-20" />
      </Animated.ScrollView>

      <PinEditModal
        isVerifying={verifyPinMutation.isPending}
        isSaving={pinMutation.isPending}
        onVerify={handleVerifyPin}
        onSubmit={handleSubmitPin}
      />

      <WithdrawModal
        visible={isWithdrawModalVisible}
        isDeleting={withdrawMutation.isPending}
        onClose={() => setIsWithdrawModalVisible(false)}
        onConfirm={handleConfirmWithdraw}
      />
    </View>
  );
}

function SettingsSection({ title, children }: SettingsSectionProps) {
  return (
    <View className="mb-3 bg-white py-4">
      <Text className="px-8 py-2 font-cafe text-base text-black/30">
        {title}
      </Text>
      <View>{children}</View>
    </View>
  );
}

function getApiErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    return error.response?.data?.message ?? fallback;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

export default SettingsScreen;

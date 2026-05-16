import React, { useEffect, useMemo } from 'react';
import axios from 'axios';
import { Alert, Linking, Pressable, Text, View } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import type { ApiResponse } from '../../api/api';
import { connectSmartThings } from '../../api/smartthings/connectSmartThings';
import { disconnectSmartThings } from '../../api/smartthings/disconnectSmartThings';
import { getSmartThingsAuthorizationUrl } from '../../api/smartthings/getSmartThingsAuthorizationUrl';
import { getSmartThingsConnection } from '../../api/smartthings/getSmartThingsConnection';
import { getSmartThingsDevices } from '../../api/smartthings/getSmartThingsDevices';
import { setDefaultSmartThingsLight } from '../../api/smartthings/setDefaultSmartThingsLight';
import { syncSmartThingsDevices } from '../../api/smartthings/syncSmartThingsDevices';
import SwapIcon from '../../assets/icons/profile/swapIcon.svg';
import MyPageMenuItem from '../../components/mypage/MyPageMenuItem';
import ProfileAvatar from '../../components/mypage/ProfileAvatar';
import { useLogout } from '../../hooks/mypage/useLogout';
import { useProfileDetail } from '../../hooks/mypage/useProfileDetail';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import type { ProfileColorTone, ProfileScreenProps } from '../../types/mypage';
import type {
  SmartThingsConnection,
  SmartThingsDevice,
} from '../../types/smartthings';

const BUG_REPORT_URL = 'https://naver.me/50B2ePqx';

function ProfileScreen({ navigate }: ProfileScreenProps) {
  const [smartThingsConnection, setSmartThingsConnection] =
    React.useState<SmartThingsConnection | null>(null);
  const [smartThingsDevices, setSmartThingsDevices] = React.useState<
    SmartThingsDevice[]
  >([]);
  const [isSmartThingsLoading, setIsSmartThingsLoading] = React.useState(false);
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(20);

  const {
    data: profiles = [],
    isLoading,
    selectedProfile,
    selectedProfileId,
  } = useSelectedProfile();
  const profileDetailQuery = useProfileDetail(selectedProfileId);
  const logoutMutation = useLogout();
  const profile = profileDetailQuery.data ?? selectedProfile;
  const profileColorTone = useMemo(() => {
    const profileIndex = profiles.findIndex(
      (item) => item.profileId === profile?.profileId,
    );

    return getCardTone(profileIndex >= 0 ? profileIndex : 0);
  }, [profile?.profileId, profiles]);

  useEffect(() => {
    opacity.value = withTiming(1, { duration: 600 });
    translateY.value = withTiming(0, {
      duration: 600,
      easing: Easing.out(Easing.back(1.5)),
    });
  }, [opacity, translateY]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const { ageInMonths, formattedBirthDate } = useMemo(() => {
    if (!profile) {
      return {
        ageInMonths: 0,
        formattedBirthDate: '-',
      };
    }

    return {
      ageInMonths: getAgeInMonths(profile.birthDate),
      formattedBirthDate: profile.birthDate
        ? profile.birthDate.replace(/-/g, '.')
        : '-',
    };
  }, [profile]);

  const handleLogout = () => {
    logoutMutation.mutate(undefined, {
      onSuccess: () => {
        navigate('Login');
      },
      onError: (error) => {
        Alert.alert(
          '로그아웃',
          getApiErrorMessage(
            error,
            '로그아웃에 실패했어요. 잠시 후 다시 시도해주세요.',
          ),
        );
      },
    });
  };

  const handleBugReport = () => {
    Linking.openURL(BUG_REPORT_URL).catch(() => {
      Alert.alert(
        '버그 제보하기',
        '버그 제보 페이지를 열지 못했어요. 잠시 후 다시 시도해주세요.',
      );
    });
  };

  const lightDevices = useMemo(
    () => smartThingsDevices.filter((device) => device.deviceType === 'LIGHT'),
    [smartThingsDevices],
  );

  const loadSmartThings = async () => {
    const [connection, devices] = await Promise.all([
      getSmartThingsConnection(),
      getSmartThingsDevices().catch(() => []),
    ]);

    setSmartThingsConnection(connection);
    setSmartThingsDevices(devices);
  };

  const completeSmartThingsConnection = async (code: string) => {
    try {
      setIsSmartThingsLoading(true);
      const connection = await connectSmartThings(code);
      const devices = await syncSmartThingsDevices();
      const lights = devices.filter((device) => device.deviceType === 'LIGHT');

      setSmartThingsConnection(connection);
      setSmartThingsDevices(devices);

      if (lights.length === 1 && !lights[0].isDefault) {
        const selectedDevice = await setDefaultSmartThingsLight(lights[0].id);
        setSmartThingsDevices((currentDevices) =>
          currentDevices.map((device) => ({
            ...device,
            isDefault: device.id === selectedDevice.id,
          })),
        );
      }

      Alert.alert(
        '삼성 스마트싱스',
        lights.length > 1
          ? '연동됐어요. 사용할 기본 조명을 선택해 주세요.'
          : '연동됐어요.',
      );
    } catch (error) {
      Alert.alert(
        '삼성 스마트싱스',
        getApiErrorMessage(error, '스마트싱스 연동에 실패했어요.'),
      );
    } finally {
      setIsSmartThingsLoading(false);
    }
  };

  const handleSmartThingsUrl = (url: string | null) => {
    if (!url || !url.startsWith('bbaekkom://smartthings/callback')) {
      return;
    }

    const code = extractQueryParam(url, 'code');
    if (!code) {
      Alert.alert('삼성 스마트싱스', '인증 code를 찾지 못했어요.');
      return;
    }

    completeSmartThingsConnection(code).catch(() => undefined);
  };

  useEffect(() => {
    loadSmartThings().catch(() => undefined);
    Linking.getInitialURL().then(handleSmartThingsUrl).catch(() => undefined);

    const subscription = Linking.addEventListener('url', (event) => {
      handleSmartThingsUrl(event.url);
    });

    return () => subscription.remove();
  }, []);

  const handleSmartThingsPress = async () => {
    try {
      setIsSmartThingsLoading(true);
      const { authorizationUrl } = await getSmartThingsAuthorizationUrl();
      await Linking.openURL(authorizationUrl);
    } catch (error) {
      Alert.alert(
        '삼성 스마트싱스',
        getApiErrorMessage(error, '스마트싱스 인증 화면을 열지 못했어요.'),
      );
      setIsSmartThingsLoading(false);
    }
  };

  const handleSmartThingsDisconnect = async () => {
    try {
      setIsSmartThingsLoading(true);
      await disconnectSmartThings();
      setSmartThingsConnection({ connected: false });
      setSmartThingsDevices([]);
    } catch (error) {
      Alert.alert(
        'SmartThings',
        getApiErrorMessage(error, '스마트싱스 연동 해제에 실패했어요.'),
      );
    } finally {
      setIsSmartThingsLoading(false);
    }
  };

  const handleDefaultLightPress = async (deviceId: number) => {
    try {
      setIsSmartThingsLoading(true);
      const selectedDevice = await setDefaultSmartThingsLight(deviceId);
      setSmartThingsDevices((devices) =>
        devices.map((device) => ({
          ...device,
          isDefault: device.id === selectedDevice.id,
        })),
      );
    } catch (error) {
      Alert.alert(
        '삼성 스마트싱스',
        getApiErrorMessage(error, '기본 조명을 선택하지 못했어요.'),
      );
    } finally {
      setIsSmartThingsLoading(false);
    }
  };

  if (isLoading || (profileDetailQuery.isLoading && !profile)) {
    return (
      <View className="flex-1 items-center justify-center bg-background-base px-6">
        <Text className="text-center font-bold text-base text-black/50">
          프로필 정보를 불러오는 중이에요...
        </Text>
      </View>
    );
  }

  if (profileDetailQuery.isError && !profile) {
    return (
      <View className="flex-1 items-center justify-center bg-background-base px-6">
        <Text className="text-center font-bold text-base text-black/50">
          프로필 정보를 불러오지 못했어요.
        </Text>
        <Text
          className="mt-4 text-center font-bold text-base text-blue-500 underline"
          onPress={() => navigate('ProfileSelect')}
        >
          프로필 선택 화면으로 가기
        </Text>
      </View>
    );
  }

  if (!profile || profiles.length === 0) {
    return (
      <View className="flex-1 items-center justify-center bg-background-base px-6">
        <Text className="text-center font-bold text-base text-black/50">
          등록된 프로필이 없어요.
        </Text>
        <Text
          className="mt-4 text-center font-bold text-base text-blue-500 underline"
          onPress={() => navigate('ProfileSelect')}
        >
          프로필 선택/생성하러 가기
        </Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background-base">
      <Animated.View className="flex-1" style={animatedStyle}>
        {/* Profile Representative Card */}
        <View>
          <View className="bg-white">
            <View className="flex-row items-center justify-between p-8">
              <Pressable
                accessibilityLabel="프로필 변경 열기"
                accessibilityRole="button"
                className="mr-4 flex-1 flex-row items-center"
                onPress={() => navigate('ProfileSelect')}
              >
                <ProfileAvatar colorTone={profileColorTone} />
                <View className="ml-5 flex-1">
                  <View className="flex-row items-center">
                    <Text
                      className="flex-shrink font-extrabold text-2xl text-black"
                      ellipsizeMode="tail"
                      numberOfLines={1}
                    >
                      {profile.name}
                    </Text>
                    <Text
                      className={`ml-1 font-extrabold text-2xl ${
                        profile.gender === 'FEMALE' ? 'text-error' : 'text-info'
                      }`}
                    >
                      {getGenderIcon(profile.gender)}
                    </Text>
                  </View>
                  <Text className="mt-1 font-bold text-base text-black/60">
                    {ageInMonths ?? 0}개월 ({formattedBirthDate}.)
                  </Text>
                </View>
              </Pressable>
              <Pressable
                accessibilityLabel="프로필 선택 화면으로 이동"
                accessibilityRole="button"
                className="h-12 w-12 items-center justify-center rounded-full bg-background-base"
                onPress={() => navigate('ProfileSelect')}
              >
                <SwapIcon height={24} opacity={0.4} width={24} />
              </Pressable>
            </View>
            <View>
              <MyPageMenuItem
                label="프로필 설정"
                onPress={() => navigate('ProfileSettings')}
                showChevron
              />
            </View>
          </View>
        </View>

        {/* Menu Section */}
        <View className="flex-1">
          <View className="my-3">
            <MyPageMenuItem
              label="리포트 보기"
              onPress={() => navigate('Report')}
              showChevron
            />
            <MyPageMenuItem
              label="설정"
              onPress={() => navigate('Settings')}
              showChevron
            />
            <MyPageMenuItem
              label={
                isSmartThingsLoading
                  ? '삼성 스마트싱스 처리 중...'
                  : smartThingsConnection?.connected
                    ? '삼성 스마트싱스 연동됨'
                    : '삼성 스마트싱스 연동'
              }
              onPress={
                isSmartThingsLoading ? undefined : handleSmartThingsPress
              }
              showChevron
            />
          </View>
          {lightDevices.length > 0 ? (
            <View className="mb-3 bg-white py-3">
              <Text className="px-8 py-2 font-cafe text-base text-black/30">
                기본 조명
              </Text>
              {lightDevices.map((device) => (
                <MyPageMenuItem
                  key={device.id}
                  label={`${device.label}${device.isDefault ? ' · 기본' : ''}`}
                  onPress={
                    isSmartThingsLoading
                      ? undefined
                      : () => handleDefaultLightPress(device.id)
                  }
                  showChevron={!device.isDefault}
                />
              ))}
            </View>
          ) : null}
          <View className="bg-white">
            {smartThingsConnection?.connected ? (
              <MyPageMenuItem
                label="삼성 스마트싱스 연동 해제"
                onPress={
                  isSmartThingsLoading ? undefined : handleSmartThingsDisconnect
                }
                destructive
              />
            ) : null}
            <MyPageMenuItem
              label={logoutMutation.isPending ? '로그아웃 중...' : '로그아웃'}
              onPress={logoutMutation.isPending ? undefined : handleLogout}
              destructive
            />
            <MyPageMenuItem
              label="버그 제보하기"
              onPress={handleBugReport}
              showChevron
            />
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

function getGenderIcon(gender: 'MALE' | 'FEMALE' | null) {
  if (gender === 'FEMALE') {
    return '♀';
  }
  if (gender === 'MALE') {
    return '♂';
  }
  return '';
}

function getAgeInMonths(birthDate: string | null | undefined) {
  if (!birthDate) {
    return 0;
  }

  const birthday = new Date(birthDate);

  if (Number.isNaN(birthday.getTime())) {
    return 0;
  }

  const today = new Date();
  const years = today.getFullYear() - birthday.getFullYear();
  const months = today.getMonth() - birthday.getMonth();
  const dayOffset = today.getDate() < birthday.getDate() ? -1 : 0;

  return Math.max(0, years * 12 + months + dayOffset);
}

function getCardTone(index: number): ProfileColorTone {
  const tones: ProfileColorTone[] = ['blue', 'yellow', 'pink', 'green'];
  return tones[index % tones.length];
}

function extractQueryParam(url: string, key: string) {
  const queryString = url.split('?')[1] ?? '';
  const params = new URLSearchParams(queryString);

  return params.get(key);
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

export default ProfileScreen;

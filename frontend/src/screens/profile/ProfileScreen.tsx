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
import SwapIcon from '../../assets/icons/profile/swapIcon.svg';
import MyPageMenuItem from '../../components/mypage/MyPageMenuItem';
import ProfileAvatar from '../../components/mypage/ProfileAvatar';
import { useLogout } from '../../hooks/mypage/useLogout';
import { useProfileDetail } from '../../hooks/mypage/useProfileDetail';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import type { ProfileColorTone, ProfileScreenProps } from '../../types/mypage';

const BUG_REPORT_URL = 'https://naver.me/50B2ePqx';

function ProfileScreen({ navigate }: ProfileScreenProps) {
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
          </View>
          <View className="bg-white">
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

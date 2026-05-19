import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { ApiResponse } from '../../api/api';
import Button from '../../components/Button';
import DetailHeader from '../../components/common/DetailHeader';
import { useProfileDetail } from '../../hooks/mypage/useProfileDetail';
import { useUpdateProfile } from '../../hooks/mypage/useUpdateProfile';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import type {
  EditableProfileGender,
  ProfileEditSelectionCardProps,
  ProfileSettingsScreenProps,
  UpdateProfileRequest,
} from '../../types/mypage';

function ProfileSettingsScreen({ navigate }: ProfileSettingsScreenProps) {
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<EditableProfileGender>(null);
  const [developmentLevel, setDevelopmentLevel] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { isLoading, selectedProfile, selectedProfileId } =
    useSelectedProfile();
  const profileDetailQuery = useProfileDetail(selectedProfileId);
  const updateProfileMutation = useUpdateProfile();
  const profile = profileDetailQuery.data ?? selectedProfile;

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

  useEffect(() => {
    if (!profile) {
      return;
    }

    setName(profile.name);
    setBirthDate(profile.birthDate);
    setGender(profile.gender);
    setDevelopmentLevel(profile.developmentLevel);
    setErrorMessage(null);
  }, [profile]);

  const canSubmit = useMemo(
    () =>
      name.trim().length > 0 &&
      isValidBirthDate(birthDate.trim()) &&
      gender !== null &&
      developmentLevel !== null,
    [birthDate, developmentLevel, gender, name],
  );

  const handleBirthDateChange = (text: string) => {
    const digits = text.replace(/\D/g, '');
    let formatted = digits;

    if (digits.length > 4) {
      formatted = `${digits.slice(0, 4)}-${digits.slice(4)}`;
    }

    if (digits.length > 6) {
      formatted = `${formatted.slice(0, 7)}-${formatted.slice(7, 9)}`;
    }

    setBirthDate(formatted);
  };

  const handleSubmit = async () => {
    if (!profile || gender === null || developmentLevel === null) {
      setErrorMessage('프로필 정보를 다시 확인해주세요.');
      return;
    }

    if (!canSubmit || updateProfileMutation.isPending) {
      setErrorMessage('프로필 정보를 다시 확인해주세요.');
      return;
    }

    const nextName = name.trim();
    const nextBirthDate = birthDate.trim();
    const payload: UpdateProfileRequest = {};

    if (nextName !== profile.name) {
      payload.name = nextName;
    }

    if (nextBirthDate !== profile.birthDate) {
      payload.birthDate = nextBirthDate;
    }

    if (gender !== profile.gender) {
      payload.gender = gender;
    }

    if (developmentLevel !== profile.developmentLevel) {
      payload.developmentLevel = developmentLevel;
    }

    if (Object.keys(payload).length === 0) {
      navigate('Profile');
      return;
    }

    setErrorMessage(null);

    try {
      await updateProfileMutation.mutateAsync({
        profileId: profile.profileId,
        payload,
      });
      navigate('Profile');
    } catch (error) {
      setErrorMessage(
        getApiErrorMessage(
          error,
          '프로필 수정에 실패했어요. 잠시 후 다시 시도해주세요.',
        ),
      );
    }
  };

  if (isLoading || (profileDetailQuery.isLoading && !profile)) {
    return (
      <View className="flex-1 bg-white">
        <DetailHeader title="프로필 설정" onBack={() => navigate('Profile')} />
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center font-cafe text-base text-black/50">
            프로필 정보를 불러오는 중이에요...
          </Text>
        </View>
      </View>
    );
  }

  if (!profile) {
    return (
      <View className="flex-1 bg-white">
        <DetailHeader title="프로필 설정" onBack={() => navigate('Profile')} />
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center font-cafe text-base text-black/50">
            설정할 프로필이 없어요.
          </Text>
          <Text
            className="mt-4 text-center font-cafe text-base text-blue-500 underline"
            onPress={() => navigate('ProfileSelect')}
          >
            프로필 선택 화면으로 가기
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background-base">
      <DetailHeader title="프로필 설정" onBack={() => navigate('Profile')} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <Animated.View className="flex-1" style={animatedStyle}>
          <ScrollView
            className="flex-1"
            contentContainerClassName="pb-6"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View>
              <View className="mb-3 bg-white py-4">
                <Text className="px-8 py-2 font-cafe text-base text-black">
                  기본 정보
                </Text>

                <View className="px-8 py-4">
                  <Text className="mb-2 font-cafe text-base text-black/50">
                    이름
                  </Text>
                  <TextInput
                    className="rounded-2xl bg-background-base px-5 py-4 font-cafe text-base text-black"
                    maxLength={20}
                    onChangeText={setName}
                    placeholder="아이 이름"
                    placeholderTextColor="#A1A1AA"
                    value={name}
                  />
                </View>

                <View className="px-8 py-4">
                  <Text className="mb-2 font-cafe text-base text-black/50">
                    생년월일
                  </Text>
                  <TextInput
                    className="rounded-2xl bg-background-base px-5 py-4 font-cafe text-base text-black"
                    keyboardType="number-pad"
                    maxLength={10}
                    onChangeText={handleBirthDateChange}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#A1A1AA"
                    value={birthDate}
                  />
                </View>

                <View className="mx-8 h-px bg-black/5" />

                <View className="px-8 py-4">
                  <Text className="mb-2 font-cafe text-base text-black/50">
                    성별
                  </Text>
                  <View className="flex-row gap-3">
                    <SelectionCard
                      active={gender === 'FEMALE'}
                      label="여아"
                      onPress={() => setGender('FEMALE')}
                    />
                    <SelectionCard
                      active={gender === 'MALE'}
                      label="남아"
                      onPress={() => setGender('MALE')}
                    />
                  </View>
                </View>
              </View>

              <View className="bg-white py-4">
                <Text className="px-8 py-2 font-cafe text-base text-black">
                  발달 수준
                </Text>
                <View className="gap-2 px-8 py-4">
                  {DEVELOPMENT_LEVEL_OPTIONS.map((option) => (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      className={`rounded-2xl border px-5 py-4 ${
                        developmentLevel === option.value
                          ? 'border-primary bg-background-base'
                          : 'border-transparent bg-background-gray'
                      }`}
                      onPress={() => setDevelopmentLevel(option.value)}
                    >
                      <Text className="font-cafe text-base text-black/80">
                        {option.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>

              {errorMessage ? (
                <Text className="mx-8 mt-4 text-center font-cafe text-sm text-error">
                  {errorMessage}
                </Text>
              ) : null}
            </View>
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>

      <View className="border-t border-black/5 bg-white px-8 py-6">
        <Button
          disabled={!canSubmit || updateProfileMutation.isPending}
          label={updateProfileMutation.isPending ? '저장 중...' : '저장하기'}
          onPress={handleSubmit}
        />
      </View>
    </View>
  );
}

function SelectionCard({
  label,
  active,
  onPress,
}: ProfileEditSelectionCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      className={`flex-1 items-center justify-center rounded-2xl border py-4 ${
        active
          ? 'border-primary bg-background-base'
          : 'border-transparent bg-zinc-100'
      }`}
      onPress={onPress}
    >
      <Text
        className={`font-cafe text-base ${
          active ? 'text-black' : 'text-black/50'
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const DEVELOPMENT_LEVEL_OPTIONS = [
  { value: 1, label: '단어를 조금씩 말해요' },
  { value: 2, label: '짧은 문장을 이어 말해요' },
  { value: 3, label: '자기 생각을 문장으로 표현할 수 있어요' },
  { value: 4, label: '긴 문장으로 제법 잘 말해요' },
  { value: 5, label: '자연스럽게 대화할 수 있어요' },
] as const;

function isValidBirthDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [yearText, monthText, dayText] = value.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return false;
  }

  const candidate = new Date(year, month - 1, day);
  const isSameDate =
    candidate.getFullYear() === year &&
    candidate.getMonth() === month - 1 &&
    candidate.getDate() === day;

  if (!isSameDate) {
    return false;
  }

  const today = new Date();
  return (
    candidate <=
    new Date(today.getFullYear(), today.getMonth(), today.getDate())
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

export default ProfileSettingsScreen;

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pressable, ScrollView, Text, View, Modal, Alert } from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { getProfiles } from '../../api/profile/getProfiles';
import { selectProfile } from '../../api/profile/selectProfile';
import { toggleDevLightOption } from '../../api/smartthings/toggleDevLightOption';
import LeftArrowIcon from '../../assets/icons/arrow/leftArrowIcon.svg';
import PlusButtonIcon from '../../assets/icons/profile/addProfile.svg';
import Face1Icon from '../../assets/icons/profile/face1.svg';
import Face2Icon from '../../assets/icons/profile/face2.svg';
import Face3Icon from '../../assets/icons/profile/face3.svg';
import { useDeleteProfile } from '../../hooks/mypage/useDeleteProfile';
import { useSelectedProfileStore } from '../../store/useSelectedProfileStore';
import type { ScreenName } from '../../types/navigation';
import type { ProfileSummary } from '../../types/profile';

type ProfileSelectScreenProps = {
  navigate: (screen: ScreenName) => void;
  onBack: () => void;
  showBackButton: boolean;
};

export default function ProfileSelectScreen({
  navigate,
  onBack,
  showBackButton,
}: ProfileSelectScreenProps) {
  const queryClient = useQueryClient();
  const setSelectedProfileId = useSelectedProfileStore(
    (state) => state.setSelectedProfileId,
  );
  const [profileToDelete, setProfileToDelete] = useState<ProfileSummary | null>(
    null,
  );
  const [clickCount, setClickCount] = useState(0);
  const deleteProfileMutation = useDeleteProfile();
  const mascotTranslateY = useSharedValue(0);

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['profiles'],
    queryFn: () => getProfiles(),
  });

  const latestSelectedProfileId = useMemo(() => {
    const latestProfile = profiles
      .filter((profile) => profile.lastSelectedAt)
      .sort((a, b) =>
        String(b.lastSelectedAt).localeCompare(String(a.lastSelectedAt)),
      )[0];

    return latestProfile?.profileId ?? null;
  }, [profiles]);

  const { mutate: selectProfileMutation, isPending: isSelecting } = useMutation(
    {
      mutationFn: selectProfile,
      onSuccess: (selectedProfile, profileId) => {
        setSelectedProfileId(selectedProfile.profileId ?? profileId);
        queryClient.setQueryData<ProfileSummary[]>(
          ['profiles'],
          (currentProfiles) =>
            currentProfiles?.map((profile) =>
              profile.profileId === selectedProfile.profileId
                ? {
                    ...profile,
                    lastSelectedAt: selectedProfile.lastSelectedAt,
                  }
                : profile,
            ),
        );
        queryClient.invalidateQueries({ queryKey: ['profiles'] });
        navigate('Home');
      },
    },
  );

  const isDeleting = deleteProfileMutation.isPending;

  useEffect(() => {
    mascotTranslateY.value = withRepeat(
      withTiming(-14, {
        duration: 900,
        easing: Easing.inOut(Easing.quad),
      }),
      -1,
      true,
    );
  }, [mascotTranslateY]);

  const mascotAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: mascotTranslateY.value }],
  }));

  const handleMascotClick = async () => {
    const nextCount = clickCount + 1;
    if (nextCount >= 5) {
      setClickCount(0);
      try {
        const isEnabled = await toggleDevLightOption();
        Alert.alert(
          '개발자 모드',
          `조명 강제 제어 옵션이 ${isEnabled ? '활성화' : '비활성화'}되었습니다.`,
        );
      } catch (error) {
        console.error('Failed to toggle dev light option:', error);
      }
    } else {
      setClickCount(nextCount);
    }
  };

  const confirmDelete = () => {
    if (profileToDelete) {
      deleteProfileMutation.mutate(profileToDelete.profileId, {
        onSuccess: () => setProfileToDelete(null),
        onError: () => setProfileToDelete(null),
      });
    }
  };

  return (
    <View className="relative flex-1 bg-background-base px-6 py-10">
      <View>
        <View className="flex-row items-center justify-between">
          {showBackButton ? (
            <Pressable
              accessibilityLabel="뒤로 가기"
              accessibilityRole="button"
              className="h-12 w-12 items-start justify-center"
              hitSlop={12}
              onPress={onBack}
            >
              <LeftArrowIcon height={28} width={28} />
            </Pressable>
          ) : (
            <View className="h-12 w-12" />
          )}

          <Text className="flex-1 px-2 text-center font-cafe text-xl text-black">
            빼꼼을 시작할 아이는 누구인가요?
          </Text>

          <View className="h-12 w-12" />
        </View>

        <View className="items-center">
          <Pressable onPress={handleMascotClick}>
            <Animated.Image
              source={require('../../assets/images/mascot/mascot-fire-wave.webp')}
              className="mt-3 h-48 w-48"
              resizeMode="contain"
              style={mascotAnimatedStyle}
            />
          </Pressable>
        </View>
      </View>

      <ScrollView
        className="mt-8 flex-1"
        contentContainerClassName="grow pb-6"
        showsVerticalScrollIndicator={false}
      >
        {isLoading ? (
          <View className="rounded-3xl bg-white p-6">
            <Text className="font-bold text-base text-black">
              프로필을 불러오는 중이에요...
            </Text>
          </View>
        ) : (
          <View className="flex-row flex-wrap justify-between gap-y-3">
            {profiles.map((profile, index) => (
              <ProfileCard
                key={profile.profileId}
                profile={profile}
                colorTone={getCardTone(index)}
                disabled={isSelecting}
                isRecentlySelected={
                  profile.profileId === latestSelectedProfileId
                }
                onPress={() => selectProfileMutation(profile.profileId)}
                onDelete={() => setProfileToDelete(profile)}
              />
            ))}

            {profiles.length < 4 ? (
              <Pressable
                accessibilityRole="button"
                className="h-60 w-[48%] items-center justify-center rounded-2xl bg-white"
                onPress={() => navigate('ProfileOnboarding')}
              >
                <PlusButtonIcon height={56} width={56} />
              </Pressable>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Delete Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={profileToDelete !== null}
        onRequestClose={() => setProfileToDelete(null)}
      >
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-[340px] items-center rounded-[32px] bg-white p-6 shadow-sm">
            <Text className="text-center font-extrabold text-2xl text-black">
              정말로 지울까요?
            </Text>
            <Text className="mt-3 text-center font-regular text-[15px] leading-6 text-black/60">
              {profileToDelete?.name}의 프로필을 지우고 나면{'\n'}예전 대화,
              캐릭터 친구, 리포트를{'\n'}다시 볼 수 없어요.
            </Text>

            <View className="mt-8 w-full flex-row gap-3">
              <Pressable
                accessibilityRole="button"
                className="flex-1 items-center justify-center rounded-[24px] bg-background-gray py-4"
                onPress={() => setProfileToDelete(null)}
              >
                <Text className="font-bold text-lg text-black/70">취소</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className="flex-1 items-center justify-center rounded-[24px] bg-[#FF5A5A] py-4"
                disabled={isDeleting}
                onPress={confirmDelete}
              >
                <Text className="font-bold text-lg text-white">
                  {isDeleting ? '지우는 중...' : '지우기'}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ProfileCard({
  profile,
  onPress,
  onDelete,
  disabled,
  colorTone,
  isRecentlySelected,
}: {
  profile: ProfileSummary;
  onPress: () => void;
  onDelete: () => void;
  disabled: boolean;
  colorTone: 'blue' | 'yellow' | 'pink' | 'green';
  isRecentlySelected: boolean;
}) {
  const ageInMonths = getAgeInMonths(profile.birthDate);
  const selectedLabel = isRecentlySelected ? '최근 선택됨' : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className={`relative h-60 w-[48%] rounded-2xl p-4 ${CARD_BG_CLASS[colorTone]} ${
        disabled ? 'opacity-60' : 'opacity-100'
      }`}
      disabled={disabled}
      onPress={onPress}
    >
      <View className="flex-row items-start justify-between">
        <Text className="mt-1 font-bold text-xs text-black/70">
          {selectedLabel}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          className="h-8 w-8 items-center justify-center"
          hitSlop={15}
        >
          <Text className="font-bold text-sm text-black/50">✕</Text>
        </Pressable>
      </View>

      <View className="flex-1 items-center justify-center">
        <FaceIcon colorTone={colorTone} />
      </View>

      <Text className="font-extrabold text-lg text-black">{profile.name}</Text>
      <View className="mt-1 flex-row items-center justify-between">
        <Text className="font-bold text-xs text-black/70">{`${ageInMonths}개월`}</Text>
      </View>
    </Pressable>
  );
}

const CARD_BG_CLASS: Record<'blue' | 'yellow' | 'pink' | 'green', string> = {
  blue: 'bg-profile-blue',
  yellow: 'bg-profile-yellow',
  pink: 'bg-profile-pink',
  green: 'bg-profile-green',
};

function getCardTone(index: number): 'blue' | 'yellow' | 'pink' | 'green' {
  const tones: Array<'blue' | 'yellow' | 'pink' | 'green'> = [
    'blue',
    'yellow',
    'pink',
    'green',
  ];
  return tones[index % tones.length];
}

function FaceIcon({
  colorTone,
}: {
  colorTone: 'blue' | 'yellow' | 'pink' | 'green';
}) {
  switch (colorTone) {
    case 'blue':
      return <Face1Icon height={34} width={60} />;
    case 'yellow':
      return <Face2Icon height={38} width={60} />;
    case 'pink':
      return <Face3Icon height={40} width={60} />;
    case 'green':
      return <Face1Icon height={34} width={60} />;
    default:
      return <Face1Icon height={34} width={60} />;
  }
}

function getAgeInMonths(birthDate: string): number {
  const today = new Date();
  const birthday = new Date(birthDate);

  const years = today.getFullYear() - birthday.getFullYear();
  const months = today.getMonth() - birthday.getMonth();
  const dayOffset = today.getDate() < birthday.getDate() ? -1 : 0;

  return Math.max(0, years * 12 + months + dayOffset);
}

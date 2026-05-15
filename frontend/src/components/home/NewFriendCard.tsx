import { Image, Pressable, Text, View } from 'react-native';

import RightArrowIcon from '../../assets/icons/arrow/rightArrowIcon.svg';
import type { HomeCardLayout } from '../../screens/home/HomeScreen';
import type { CharacterCreationLimit } from '../../types/character';

const CAMERA_IMAGE = require('../../assets/images/webp/home/camera.webp');

type NewFriendCardProps = {
  cardWidth: number;
  creationLimit?: CharacterCreationLimit | null;
  hasCreationLimitError?: boolean;
  isCreationLimitLoading?: boolean;
  layout: HomeCardLayout;
  onPress: () => void;
};

function NewFriendCard({
  cardWidth,
  creationLimit,
  hasCreationLimitError = false,
  isCreationLimitLoading = false,
  layout,
  onPress,
}: NewFriendCardProps) {
  const creationLimitLabel = getCreationLimitLabel(
    creationLimit,
    hasCreationLimitError,
    isCreationLimitLoading,
  );

  return (
    <View className="items-center" style={{ width: cardWidth }}>
      <View
        className="w-full items-center justify-center overflow-visible rounded-[32px] bg-tertiary"
        style={{
          height: layout.heroHeight,
          marginTop: layout.heroTopMargin,
        }}
      >
        <View className="absolute bottom-12 left-6 size-16 rounded-full bg-primary" />
        <Image
          className="absolute"
          resizeMode="contain"
          source={CAMERA_IMAGE}
          style={{
            height: layout.imageHeight,
            top: -Math.round(layout.imageHeight * 0.22),
            width: Math.min(layout.imageWidth, cardWidth + 20),
          }}
        />
      </View>

      <Text
        className="text-center font-cafe text-black"
        style={{
          fontSize: layout.titleFontSize,
          lineHeight: layout.titleLineHeight,
          marginTop: layout.titleTopMargin,
        }}
      >
        새로운{`\n`}친구 찾기
      </Text>
      <Text
        className="text-center font-cafeAir text-lg leading-7 text-black"
        style={{ marginTop: layout.descriptionTopMargin }}
      >
        사물을 찍어서 친구를 만들어보아요!
      </Text>

      <Pressable
        accessibilityRole="button"
        className="w-full overflow-hidden rounded-full border border-black/5 bg-white"
        onPress={onPress}
        style={{
          height: layout.buttonHeight,
          marginTop: layout.buttonTopMargin,
        }}
      >
        {({ pressed }) => (
          <View
            className={`h-full w-full flex-row items-center justify-center ${
              pressed ? 'opacity-70' : 'opacity-100'
            }`}
          >
            <Text className="font-cafe text-lg leading-7 text-black">
              친구 만들러 가기
            </Text>
            <RightArrowIcon height={24} width={24} />
          </View>
        )}
      </Pressable>
      <Text
        className="text-center font-cafe text-base leading-6 text-black/65"
        style={{ marginTop: 14 }}
      >
        {creationLimitLabel}
      </Text>
    </View>
  );
}

function getCreationLimitLabel(
  creationLimit?: CharacterCreationLimit | null,
  hasError = false,
  isLoading = false,
) {
  if (isLoading) {
    return '캐릭터 생성 횟수를 확인 중이에요';
  }

  if (hasError) {
    return '캐릭터 생성 횟수를 불러오지 못했어요';
  }

  if (!creationLimit) {
    return '캐릭터 생성 횟수를 확인 중이에요';
  }

  if (!creationLimit.canCreate || creationLimit.remainingCount <= 0) {
    return '오늘은 캐릭터 생성 횟수가 없어요';
  }

  return `오늘 캐릭터 생성 ${creationLimit.remainingCount}회 남았어요`;
}

export default NewFriendCard;

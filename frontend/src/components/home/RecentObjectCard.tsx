import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import RightArrowIcon from '../../assets/icons/arrow/rightArrowIcon.svg';
import type { HomeCardLayout } from '../../screens/home/HomeScreen';
import type { CharacterDetail } from '../../types/character';
import CharacterArtwork from '../collection/CharacterArtwork';

type RecentObjectCardProps = {
  cardWidth: number;
  layout: HomeCardLayout;
  recentCharacter: CharacterDetail;
  isStartingConversation: boolean;
  onStartConversationPress: () => void;
};

function RecentObjectCard({
  cardWidth,
  layout,
  recentCharacter,
  isStartingConversation,
  onStartConversationPress,
}: RecentObjectCardProps) {
  const recentCharacterWithLegacyField = recentCharacter as CharacterDetail & {
    thumnailImageUrl?: string | null;
  };
  const thumbnailImageUrl =
    recentCharacter.thumbnailImageUrl ??
    recentCharacterWithLegacyField.thumnailImageUrl ??
    null;
  const characterName = recentCharacter.characterName ?? '친구';
  const conversationNameSuffix = characterName.endsWith('이') ? '랑' : '이랑';
  const actionLabel = isStartingConversation ? '준비 중...' : '대화하러 가기';

  return (
    <View className="items-center" style={{ width: cardWidth }}>
      <View
        className="w-full"
        style={[
          styles.heroFrame,
          {
            height: layout.heroHeight,
            marginTop: layout.heroTopMargin,
          },
        ]}
      >
        <View style={styles.heroBackground} />
        <View style={styles.ovalWrapper}>
          <View
            style={[
              styles.oval,
              {
                height: Math.round(layout.heroHeight * 0.46),
                width: Math.min(250, cardWidth * 0.78),
              },
            ]}
          />
        </View>
        <View style={styles.thumbnailWrapper}>
          {thumbnailImageUrl ? (
            <Image
              resizeMode="contain"
              source={{ uri: thumbnailImageUrl }}
              style={{
                height: layout.recentImageSize,
                width: layout.recentImageSize,
              }}
            />
          ) : (
            <CharacterArtwork
              fallbackSize={layout.recentImageSize}
              imageUrl={recentCharacter.characterImageUrl}
              sizeClassName=""
              style={{
                height: layout.recentImageSize,
                width: layout.recentImageSize,
              }}
            />
          )}
        </View>
      </View>

      <Text
        className="text-center font-cafe text-black"
        style={{
          fontSize: layout.titleFontSize,
          lineHeight: layout.titleLineHeight,
          marginTop: layout.titleTopMargin,
        }}
      >
        최근{`\n`}대화한 친구
      </Text>
      <Text
        className="font-regular text-center text-lg leading-7 text-black"
        numberOfLines={1}
        style={{ marginTop: layout.descriptionTopMargin }}
      >
        {characterName}
        {conversationNameSuffix} 대화하러 가요!
      </Text>
      <Pressable
        accessibilityLabel={`${characterName}와 대화하러 가기`}
        accessibilityRole="button"
        className="w-full overflow-hidden rounded-full border border-black/5 bg-white"
        disabled={isStartingConversation}
        onPress={onStartConversationPress}
        style={{
          height: layout.buttonHeight,
          marginTop: layout.buttonTopMargin,
        }}
      >
        {({ pressed }) => (
          <View
            className={`h-full w-full flex-row items-center justify-center ${
              pressed || isStartingConversation ? 'opacity-70' : 'opacity-100'
            }`}
          >
            <Text className="font-cafe text-lg leading-7 text-black">
              {actionLabel}
            </Text>
            <RightArrowIcon height={24} width={24} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  heroBackground: {
    backgroundColor: '#FEDA33',
    borderColor: 'rgba(0, 0, 0, 0.05)',
    borderRadius: 32,
    borderWidth: 1,
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  heroFrame: {
    height: 246,
    position: 'relative',
  },
  oval: {
    backgroundColor: '#FFFFFF',
    borderRadius: 64,
    height: 114,
    width: 250,
  },
  ovalWrapper: {
    alignItems: 'center',
    bottom: 15,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  thumbnailWrapper: {
    alignItems: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: -13,
    zIndex: 10,
  },
});

export default RecentObjectCard;

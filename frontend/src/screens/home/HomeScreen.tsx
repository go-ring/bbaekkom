import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { getRecentCharacter } from '../../api/character/getRecentCharacter';
import { startConversation } from '../../api/conversation/startConversation';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import NewFriendCard from '../../components/home/NewFriendCard';
import ProfileChip from '../../components/home/ProfileChip';
import RecentObjectCard from '../../components/home/RecentObjectCard';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import { useConversationStore } from '../../store/useConversationStore';
import type { ProfileColorTone } from '../../types/mypage';
import type { ScreenName } from '../../types/navigation';

const DEFAULT_CONVERSATION_MINUTES = 10;
const CARD_GAP = 18;
const DEFAULT_SCREEN_SIDE_PADDING = 30;
const COMPACT_SCREEN_SIDE_PADDING = 20;
const HOME_SCROLL_BOTTOM_PADDING = 28;

type HomeScreenProps = {
  navigate: (screen: ScreenName) => void;
};

export type HomeCardLayout = {
  buttonHeight: number;
  buttonTopMargin: number;
  descriptionTopMargin: number;
  heroHeight: number;
  heroTopMargin: number;
  imageHeight: number;
  imageWidth: number;
  recentImageSize: number;
  titleFontSize: number;
  titleLineHeight: number;
  titleTopMargin: number;
};

function HomeScreen({ navigate }: HomeScreenProps) {
  const { width } = useWindowDimensions();
  const [activePageIndex, setActivePageIndex] = useState(0);
  const screenSidePadding =
    width < 360 ? COMPACT_SCREEN_SIDE_PADDING : DEFAULT_SCREEN_SIDE_PADDING;
  const cardWidth = Math.max(width - screenSidePadding * 2, 240);
  const snapInterval = cardWidth + CARD_GAP;

  const setConversation = useConversationStore(
    (state) => state.setConversation,
  );
  const {
    data: profiles = [],
    selectedProfile,
    selectedProfileId,
  } = useSelectedProfile();
  const profileColorTone = useMemo(() => {
    const profileIndex = profiles.findIndex(
      (profile) => profile.profileId === selectedProfile?.profileId,
    );

    return getProfileTone(profileIndex >= 0 ? profileIndex : 0);
  }, [profiles, selectedProfile?.profileId]);

  const recentCharacterQuery = useQuery({
    queryKey: ['recentCharacter', selectedProfileId],
    queryFn: () => getRecentCharacter(selectedProfileId as number),
    enabled: selectedProfileId !== null,
  });

  const recentCharacter = recentCharacterQuery.data ?? null;
  const hasRecentCharacter =
    !recentCharacterQuery.isError && recentCharacter !== null;
  const requestedTimerMinutes =
    recentCharacter?.lastTimerMinutes ?? DEFAULT_CONVERSATION_MINUTES;
  const pageCount = hasRecentCharacter ? 2 : 1;

  const startConversationMutation = useMutation({
    mutationFn: () => {
      if (!selectedProfileId || !recentCharacter) {
        throw new Error(
          'Selected profile and recent character are required to start conversation.',
        );
      }

      return startConversation(selectedProfileId, {
        characterId: recentCharacter.characterId,
        requestedTimerMinutes,
      });
    },
    onError: (error) => {
      console.log('대화 시작 실패:', error);
    },
    onSuccess: (data) => {
      console.log('대화 시작 성공:', data.chatSessionId);
      setConversation(
        selectedProfileId as number,
        data.chatSessionId,
        data.character ?? recentCharacter,
      );
      navigate('Conversation');
    },
  });

  return (
    <View className="flex-1 bg-background-base">
      <View className="flex-1">
        <View className="bg-white p-6">
          <ProfileChip
            colorTone={profileColorTone}
            profileName={selectedProfile?.name ?? '아이'}
          />
        </View>

        {recentCharacterQuery.isLoading ? (
          <LoadingIndicator
            className="flex-1"
            label="최근 대화한 친구를 불러오는 중이에요."
          />
        ) : (
          <ScrollView
            className="flex-1"
            contentContainerStyle={{
              paddingBottom: HOME_SCROLL_BOTTOM_PADDING,
            }}
            showsVerticalScrollIndicator={false}
          >
            <ScrollView
              key={`${selectedProfileId ?? 'none'}-${
                hasRecentCharacter ? 'recent' : 'new'
              }`}
              horizontal
              className="pb-4"
              contentContainerStyle={{
                gap: CARD_GAP,
                paddingHorizontal: screenSidePadding,
              }}
              decelerationRate="fast"
              showsHorizontalScrollIndicator={false}
              snapToInterval={snapInterval}
              snapToStart
              onMomentumScrollEnd={(event) => {
                const nextIndex = Math.round(
                  event.nativeEvent.contentOffset.x / snapInterval,
                );
                setActivePageIndex(Math.min(nextIndex, pageCount - 1));
              }}
            >
              {hasRecentCharacter ? (
                <RecentObjectCard
                  cardWidth={cardWidth}
                  layout={HOME_CARD_LAYOUT}
                  recentCharacter={recentCharacter}
                  isStartingConversation={
                    startConversationMutation.isPending || !selectedProfileId
                  }
                  onStartConversationPress={() =>
                    startConversationMutation.mutate()
                  }
                />
              ) : null}

              <NewFriendCard
                cardWidth={cardWidth}
                layout={HOME_CARD_LAYOUT}
                onPress={handleNewFriendPress}
              />
            </ScrollView>

            {pageCount > 1 ? (
              <View style={styles.pageIndicator}>
                {Array.from({ length: pageCount }).map((_, index) => (
                  <View
                    key={index}
                    className={`size-4 rounded-full ${
                      activePageIndex === index ? 'bg-black/70' : 'bg-black/10'
                    }`}
                  />
                ))}
              </View>
            ) : null}
          </ScrollView>
        )}
      </View>
    </View>
  );

  function handleNewFriendPress() {
    navigate('ObjectInAppCamera');
  }
}

function getProfileTone(index: number): ProfileColorTone {
  const tones: ProfileColorTone[] = ['blue', 'yellow', 'pink', 'green'];
  return tones[index % tones.length];
}

const HOME_CARD_LAYOUT: HomeCardLayout = {
  buttonHeight: 68,
  buttonTopMargin: 28,
  descriptionTopMargin: 16,
  heroHeight: 246,
  heroTopMargin: 80,
  imageHeight: 292,
  imageWidth: 330,
  recentImageSize: 275,
  titleFontSize: 44,
  titleLineHeight: 58,
  titleTopMargin: 44,
};

const styles = StyleSheet.create({
  pageIndicator: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    paddingBottom: 12,
    paddingTop: 8,
  },
});

export default HomeScreen;

import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { getRecentCharacter } from '../../api/character/getRecentCharacter';
import { getCharacterCreationLimit } from '../../api/character/getCharacterCreationLimit';
import ConversationLoadingScreen from '../../components/conversation/ConversationLoadingScreen';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import NewFriendCard from '../../components/home/NewFriendCard';
import ProfileChip from '../../components/home/ProfileChip';
import RecentObjectCard from '../../components/home/RecentObjectCard';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import type { CharacterDetail, CharacterSummary } from '../../types/character';
import type { ProfileColorTone } from '../../types/mypage';
import type { ScreenName } from '../../types/navigation';

const DEFAULT_CONVERSATION_MINUTES = 10;
const CARD_GAP = 18;
const DEFAULT_SCREEN_SIDE_PADDING = 30;
const COMPACT_SCREEN_SIDE_PADDING = 20;
const HOME_SCROLL_BOTTOM_PADDING = 28;

type HomeScreenProps = {
  navigate: (screen: ScreenName) => void;
  onConversationLoadingChange?: (isLoading: boolean) => void;
};

type ConversationStartRequest = {
  character: CharacterDetail | CharacterSummary;
  profileId: number;
  requestedTimerMinutes: number;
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

function HomeScreen({
  navigate,
  onConversationLoadingChange,
}: HomeScreenProps) {
  const { width } = useWindowDimensions();
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [conversationStartRequest, setConversationStartRequest] =
    useState<ConversationStartRequest | null>(null);
  const screenSidePadding =
    width < 360 ? COMPACT_SCREEN_SIDE_PADDING : DEFAULT_SCREEN_SIDE_PADDING;
  const cardWidth = Math.max(width - screenSidePadding * 2, 240);
  const snapInterval = cardWidth + CARD_GAP;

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

  const characterCreationLimitQuery = useQuery({
    queryKey: ['characterCreationLimit', selectedProfileId],
    queryFn: () =>
      getCharacterCreationLimit({ profileId: selectedProfileId as number }),
    enabled: selectedProfileId !== null,
    staleTime: 1000 * 30,
  });

  const recentCharacter = recentCharacterQuery.data ?? null;
  const hasRecentCharacter =
    !recentCharacterQuery.isError && recentCharacter !== null;
  const requestedTimerMinutes =
    recentCharacter?.lastTimerMinutes ?? DEFAULT_CONVERSATION_MINUTES;
  const pageCount = hasRecentCharacter ? 2 : 1;

  const startConversationFromRecentCharacter = () => {
    if (!selectedProfileId || !recentCharacter) {
      return;
    }

    setConversationStartRequest({
      character: recentCharacter,
      profileId: selectedProfileId,
      requestedTimerMinutes,
    });
  };

  const completeConversationStart = () => {
    setConversationStartRequest(null);
    navigate('Conversation');
  };

  useEffect(() => {
    onConversationLoadingChange?.(Boolean(conversationStartRequest));

    return () => onConversationLoadingChange?.(false);
  }, [conversationStartRequest, onConversationLoadingChange]);

  if (conversationStartRequest) {
    return (
      <ConversationLoadingScreen
        character={conversationStartRequest.character}
        onCancel={() => setConversationStartRequest(null)}
        onReady={completeConversationStart}
        profileId={conversationStartRequest.profileId}
        requestedTimerMinutes={conversationStartRequest.requestedTimerMinutes}
      />
    );
  }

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
                    conversationStartRequest !== null || !selectedProfileId
                  }
                  onStartConversationPress={startConversationFromRecentCharacter}
                />
              ) : null}

              <NewFriendCard
                cardWidth={cardWidth}
                creationLimit={characterCreationLimitQuery.data ?? null}
                hasCreationLimitError={characterCreationLimitQuery.isError}
                isCreationLimitLoading={
                  selectedProfileId === null ||
                  characterCreationLimitQuery.isLoading ||
                  characterCreationLimitQuery.isFetching
                }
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
  heroTopMargin: 48,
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

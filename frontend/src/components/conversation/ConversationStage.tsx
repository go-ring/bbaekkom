import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import { ImageBackground, type LayoutChangeEvent } from 'react-native';

import LoadingIndicator from '../common/LoadingIndicator';

const DAY_START_HOUR = 6;
const NIGHT_START_HOUR = 18;

const HOUSE_BACKGROUND = require('../../assets/images/webp/conversation/house.webp');

type ConversationStageProps = {
  children: ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
};

function ConversationStage({ children, onLayout }: ConversationStageProps) {
  const stage = useMemo(() => getConversationStageBackground(), []);
  const [isBackgroundLoaded, setIsBackgroundLoaded] = useState(false);

  return (
    <ImageBackground
      className="flex-1 px-6 py-6"
      onLayout={onLayout}
      onLoadEnd={() => setIsBackgroundLoaded(true)}
      onLoadStart={() => setIsBackgroundLoaded(false)}
      resizeMode="cover"
      source={stage.source}
    >
      {!isBackgroundLoaded ? (
        <LoadingIndicator
          className="absolute inset-0 bg-background-base"
          label="대화 화면을 불러오는 중이에요."
        />
      ) : null}
      {children}
    </ImageBackground>
  );
}

function getConversationStageBackground(date = new Date()) {
  getConversationStagePeriod(date);

  // if (period === 'night') {
  // return { source: NIGHT_BACKGROUND, tone: 'night' as const };
  // }

  // if (Math.random() < MORNING_BACKGROUND_CHANCE) {
  // return { source: MORNING_BACKGROUND, tone: 'morning' as const };
  // }

  return { source: HOUSE_BACKGROUND, tone: 'day' as const };
}

function getConversationStagePeriod(date = new Date()) {
  const hour = date.getHours();

  if (hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR) {
    return 'day';
  }

  return 'night';
}

export default ConversationStage;

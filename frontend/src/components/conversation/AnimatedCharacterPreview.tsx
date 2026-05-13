import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import CompositedCharacterArtwork from '../character/CompositedCharacterArtwork';
import type { CharacterDetail } from '../../types/character';
import BubblePopReactionAnimation from './BubblePopReactionAnimation';
import GreetingHandAnimation from './GreetingHandAnimation';
import HappyJumpAnimation from './HappyJumpAnimation';
import LaughRollAnimation from './LaughRollAnimation';
import ListeningEarAnimation from './ListeningEarAnimation';
import ConversationErrorReaction from './ConversationErrorReaction';
import ThinkingAnimation from './ThinkingAnimation';

// h-80 = 320px, 절반 = 아래쪽 피벗 지점
const CHARACTER_VIEW_HALF_HEIGHT = 160;

type AnimatedCharacterPreviewProps = {
  character: CharacterDetail | null;
  emotion?: string | null;
  frameless?: boolean;
  bubblePopReactionDirection?: -1 | 1;
  bubblePopReactionKey?: number;
  onBubblePopReactionComplete?: () => void;
  greetingAnimationKey?: number;
  happyJumpAnimationKey?: number;
  laughAnimationKey?: number;
  errorReactionKey?: number;
  errorReactionMessage?: string;
  isListening?: boolean;
  isThinking?: boolean;
};

function AnimatedCharacterPreview({
  character,
  emotion,
  frameless = false,
  bubblePopReactionDirection = 1,
  bubblePopReactionKey = 0,
  onBubblePopReactionComplete,
  greetingAnimationKey = 0,
  happyJumpAnimationKey = 0,
  laughAnimationKey = 0,
  errorReactionKey = 0,
  errorReactionMessage = '',
  isListening = false,
  isThinking = false,
}: AnimatedCharacterPreviewProps) {
  const characterRotateY = useSharedValue(0);
  const bodySwayRotate = useSharedValue(0);

  useEffect(() => {
    characterRotateY.value = withTiming(isListening ? -40 : 0, { duration: 400 });
  }, [isListening, characterRotateY]);

  useEffect(() => {
    if (isThinking) {
      bodySwayRotate.value = withRepeat(
        withTiming(8, { duration: 600, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );
    } else {
      cancelAnimation(bodySwayRotate);
      bodySwayRotate.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) });
    }
  }, [isThinking, bodySwayRotate]);

  const characterPerspectiveStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 600 },
      { rotateY: `${characterRotateY.value}deg` },
    ],
  }));

  // 아래를 고정점으로 삼은 스프링 스웨이 — translateY로 피벗 이동 후 rotate
  const bodySwayStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: CHARACTER_VIEW_HALF_HEIGHT },
      { rotate: `${bodySwayRotate.value}deg` },
      { translateY: -CHARACTER_VIEW_HALF_HEIGHT },
    ],
  }));

  if (frameless) {
    return (
      <View className="h-80 w-80 items-center justify-center overflow-visible">
        <Animated.View className="items-center justify-center" style={characterPerspectiveStyle}>
          <BubblePopReactionAnimation
            direction={bubblePopReactionDirection}
            onComplete={onBubblePopReactionComplete}
            triggerKey={bubblePopReactionKey}
          >
            <HappyJumpAnimation triggerKey={happyJumpAnimationKey}>
              <LaughRollAnimation triggerKey={laughAnimationKey}>
                <Animated.View style={bodySwayStyle}>
                  <View className="h-80 w-80 items-center justify-center overflow-visible">
                    <CompositedCharacterArtwork
                      baseImageUrl={
                        character?.baseImageUrl ??
                        character?.baseImage?.imageUrl ??
                        character?.characterImageUrl
                      }
                      emotion={emotion ?? character?.defaultEmotion}
                      faceAssets={character?.faceAssets}
                      facePosition={character?.facePosition}
                      size={288}
                      isThinking={isThinking}
                    />
                    <GreetingHandAnimation triggerKey={greetingAnimationKey} />
                    <ListeningEarAnimation isListening={isListening} />
                    <ThinkingAnimation isThinking={isThinking} />
                  </View>
                </Animated.View>
              </LaughRollAnimation>
            </HappyJumpAnimation>
          </BubblePopReactionAnimation>
        </Animated.View>
        <ConversationErrorReaction
          message={errorReactionMessage}
          triggerKey={errorReactionKey}
        />
      </View>
    );
  }

  return (
    <View className="rounded-2xl bg-white px-4 pb-4 pt-5">
      <View className="items-center">
        <BubblePopReactionAnimation
          direction={bubblePopReactionDirection}
          onComplete={onBubblePopReactionComplete}
          triggerKey={bubblePopReactionKey}
        >
          <HappyJumpAnimation triggerKey={happyJumpAnimationKey}>
            <LaughRollAnimation triggerKey={laughAnimationKey}>
              <View className="h-72 w-72 items-center justify-center overflow-hidden rounded-2xl bg-background-base">
                <CompositedCharacterArtwork
                  baseImageUrl={
                    character?.baseImageUrl ??
                    character?.baseImage?.imageUrl ??
                    character?.characterImageUrl
                  }
                  emotion={emotion ?? character?.defaultEmotion}
                  faceAssets={character?.faceAssets}
                  facePosition={character?.facePosition}
                  size={224}
                />
                <GreetingHandAnimation triggerKey={greetingAnimationKey} />
              </View>
            </LaughRollAnimation>
          </HappyJumpAnimation>
        </BubblePopReactionAnimation>

        <Text className="mt-4 text-center font-extrabold text-2xl text-black">
          {character?.characterName ?? character?.objectName ?? '캐릭터'}
        </Text>
      </View>
    </View>
  );
}

export default AnimatedCharacterPreview;

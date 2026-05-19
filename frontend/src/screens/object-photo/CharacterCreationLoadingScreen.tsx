import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import LeftArrowIcon from '../../assets/icons/arrow/leftArrowIcon.svg';

const BEAR_PEEK_IMAGE = require('../../assets/images/mascot/mascot-bear-peek-loading.png');
const FIRE_PET_IMAGE = require('../../assets/images/mascot/mascot-fire-wave-loading.png');
const SPARKLE_DURATION_MS = 2200;
const SOUL_GATHER_MS = 520;
const SOUL_ABSORB_MS = 1500;
const CAFE_FONT_FAMILY = Platform.select({
  ios: 'Cafe24 Ssurround OTF Bold',
  android: 'Cafe24Ssurround',
  default: 'Cafe24Ssurround',
});

type CharacterCreationLoadingScreenProps = {
  imageUri?: string | null;
  isComplete?: boolean;
  onBack?: () => void;
  onCompleteAnimationEnd?: () => void;
};

const STATUS_MESSAGES = [
  '사물의 모습을 살펴보고 있어요',
  '어울리는 표정을 준비하고 있어요',
  '새 친구의 성격을 만들고 있어요',
  '곧 빼꼼 하고 나타나요',
] as const;

const SPARKLES = [
  { delay: 0, size: 10, x: 46, y: 76 },
  { delay: 260, size: 7, x: 250, y: 68 },
  { delay: 520, size: 12, x: 276, y: 210 },
  { delay: 780, size: 8, x: 58, y: 238 },
] as const;

function CharacterCreationLoadingScreen({
  imageUri,
  isComplete = false,
  onBack,
  onCompleteAnimationEnd,
}: CharacterCreationLoadingScreenProps) {
  const [messageIndex, setMessageIndex] = useState(0);
  const floatProgress = useSharedValue(0);
  const glowProgress = useSharedValue(0);
  const peekProgress = useSharedValue(0);
  const petProgress = useSharedValue(0);
  const sparkleProgress = useSharedValue(0);
  const completeProgress = useSharedValue(0);

  useEffect(() => {
    floatProgress.value = 0;
    glowProgress.value = 0;
    peekProgress.value = 0;
    petProgress.value = 0;
    sparkleProgress.value = 0;

    floatProgress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1300, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1300, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    glowProgress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1200, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    peekProgress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }),
        withTiming(0, { duration: 1100, easing: Easing.in(Easing.cubic) }),
        withTiming(0, { duration: 900 }),
      ),
      -1,
      false,
    );
    petProgress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 4200, easing: Easing.linear }),
        withTiming(0, { duration: 0 }),
      ),
      -1,
      false,
    );
    sparkleProgress.value = withRepeat(
      withSequence(
        withTiming(1, { duration: SPARKLE_DURATION_MS, easing: Easing.linear }),
        withTiming(0, { duration: 0 }),
      ),
      -1,
      false,
    );

    const messageTimer = setInterval(() => {
      setMessageIndex((current) => (current + 1) % STATUS_MESSAGES.length);
    }, 3000);

    return () => {
      clearInterval(messageTimer);
      cancelAnimation(floatProgress);
      cancelAnimation(glowProgress);
      cancelAnimation(peekProgress);
      cancelAnimation(petProgress);
      cancelAnimation(sparkleProgress);
      cancelAnimation(completeProgress);
    };
    // Shared values are stable Reanimated refs. Start this animation set once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isComplete) {
      completeProgress.value = 0;
      return;
    }

    completeProgress.value = withSequence(
      withTiming(0.22, {
        duration: SOUL_GATHER_MS,
        easing: Easing.out(Easing.cubic),
      }),
      withTiming(
        1,
        { duration: SOUL_ABSORB_MS, easing: Easing.inOut(Easing.cubic) },
        (finished) => {
          if (finished && onCompleteAnimationEnd) {
            runOnJS(onCompleteAnimationEnd)();
          }
        },
      ),
    );
  }, [completeProgress, isComplete, onCompleteAnimationEnd]);

  const objectStyle = useAnimatedStyle(() => ({
    opacity: 1,
    transform: [
      { translateY: -8 * floatProgress.value },
      {
        scale:
          1 +
          floatProgress.value * 0.025 +
          Math.sin(completeProgress.value * Math.PI) * 0.08,
      },
      {
        rotate: `${-1.5 + floatProgress.value * 3 + Math.sin(completeProgress.value * Math.PI) * 3}deg`,
      },
    ],
  }));

  const glowStyle = useAnimatedStyle(() => ({
    opacity:
      0.28 +
      glowProgress.value * 0.22 +
      Math.sin(completeProgress.value * Math.PI) * 0.18,
    transform: [
      {
        scale:
          0.94 +
          glowProgress.value * 0.12 +
          Math.sin(completeProgress.value * Math.PI) * 0.18,
      },
    ],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.34 + glowProgress.value * 0.18,
    transform: [
      { rotate: `${petProgress.value * 360}deg` },
      { scale: 0.96 + glowProgress.value * 0.05 },
    ],
  }));

  const objectShadowStyle = useAnimatedStyle(() => ({
    opacity: 0.14 + glowProgress.value * 0.06,
    transform: [{ scaleX: 1.04 - floatProgress.value * 0.08 }],
  }));

  const bearMascotStyle = useAnimatedStyle(() => ({
    opacity: 0.9 + peekProgress.value * 0.1,
    transform: [
      { translateX: 16 - peekProgress.value * 10 },
      { translateY: 8 - peekProgress.value * 6 },
      { rotate: `${-2 + peekProgress.value * 2}deg` },
    ],
  }));

  const firePetStyle = useAnimatedStyle(() => {
    const angle = petProgress.value * Math.PI * 2;
    const orbitX = Math.cos(angle) * 118;
    const orbitY = Math.sin(angle) * 66 - 30;
    const pullInProgress = completeProgress.value;
    const gatherProgress = Math.min(pullInProgress / 0.22, 1);
    const travelProgress =
      pullInProgress <= 0.22 ? 0 : (pullInProgress - 0.22) / 0.78;
    const soulPulse = Math.sin(pullInProgress * Math.PI);
    const fadeProgress =
      pullInProgress < 0.88 ? 0 : (pullInProgress - 0.88) / 0.12;

    return {
      opacity: Math.max(0, 1 - fadeProgress),
      transform: [
        { translateX: orbitX * (1 - travelProgress) },
        { translateY: orbitY * (1 - travelProgress) },
        {
          scale:
            1.02 +
            glowProgress.value * 0.08 +
            gatherProgress * 0.38 -
            travelProgress * 0.72 +
            soulPulse * 0.08,
        },
        { rotate: `${Math.sin(angle) * 11 + travelProgress * 320}deg` },
      ],
    };
  });

  const soulAbsorbFlashStyle = useAnimatedStyle(() => {
    const flashProgress =
      completeProgress.value < 0.72
        ? 0
        : Math.min((completeProgress.value - 0.72) / 0.28, 1);

    return {
      opacity: flashProgress === 0 ? 0 : Math.max(0, 1 - flashProgress) * 0.75,
      transform: [{ scale: 0.72 + flashProgress * 0.52 }],
    };
  });

  return (
    <View style={styles.screen}>
      {onBack ? (
        <View pointerEvents="box-none" style={styles.backButtonLayer}>
          <Pressable
            accessibilityLabel="뒤로 가기"
            accessibilityRole="button"
            hitSlop={12}
            onPress={onBack}
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.backButtonPressed,
            ]}
          >
            <LeftArrowIcon height={30} width={30} />
          </Pressable>
        </View>
      ) : null}
      <Animated.View style={[styles.glow, glowStyle]} />
      <View style={styles.stage}>
        {SPARKLES.map((sparkle) => (
          <Sparkle
            key={`${sparkle.x}-${sparkle.y}`}
            delay={sparkle.delay}
            progress={sparkleProgress}
            size={sparkle.size}
            x={sparkle.x}
            y={sparkle.y}
          />
        ))}

        <Animated.View style={[styles.energyRing, ringStyle]}>
          <View style={styles.ringDotTop} />
          <View style={styles.ringDotBottom} />
        </Animated.View>
        <Animated.View style={[styles.objectShadow, objectShadowStyle]} />

        <Animated.View style={[styles.objectCard, objectStyle]}>
          {imageUri ? (
            <Image
              accessibilityRole="image"
              resizeMode="contain"
              source={{ uri: imageUri }}
              style={styles.objectImage}
            />
          ) : (
            <View style={styles.emptyObject}>
              <Text style={styles.emptyObjectText}>새 친구</Text>
            </View>
          )}
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={[styles.soulAbsorbFlash, soulAbsorbFlashStyle]}
        />

        <Animated.Image
          resizeMode="contain"
          source={FIRE_PET_IMAGE}
          style={[styles.firePet, firePetStyle]}
        />

        <Animated.Image
          resizeMode="contain"
          source={BEAR_PEEK_IMAGE}
          style={[styles.bearMascot, bearMascotStyle]}
        />
      </View>

      <Text style={styles.title}>빼꼼이가 새 친구를 깨우고 있어요</Text>
      <Text style={styles.subtitle}>{STATUS_MESSAGES[messageIndex]}</Text>
      <View style={styles.statusDots}>
        {STATUS_MESSAGES.map((message, index) => (
          <View
            key={message}
            style={[
              styles.statusDot,
              index === messageIndex && styles.statusDotActive,
            ]}
          />
        ))}
      </View>
      <View style={styles.notice}>
        <Text style={styles.noticeText}>생성 중에는 잠시만 기다려 주세요</Text>
      </View>
    </View>
  );
}

function Sparkle({
  delay,
  progress,
  size,
  x,
  y,
}: {
  delay: number;
  progress: SharedValue<number>;
  size: number;
  x: number;
  y: number;
}) {
  const sparkleStyle = useAnimatedStyle(() => {
    const delayedProgress =
      ((progress.value * SPARKLE_DURATION_MS - delay + SPARKLE_DURATION_MS) %
        SPARKLE_DURATION_MS) /
      SPARKLE_DURATION_MS;

    return {
      opacity:
        delayedProgress < 0.18
          ? delayedProgress / 0.18
          : Math.max(0, 1 - delayedProgress),
      transform: [
        { translateY: -delayedProgress * 24 },
        { scale: 0.7 + delayedProgress * 0.7 },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        styles.sparkle,
        {
          height: size,
          left: x,
          top: y,
          width: size,
        },
        sparkleStyle,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  bearMascot: {
    bottom: 44,
    height: 228,
    position: 'absolute',
    right: -82,
    width: 228,
    zIndex: 2,
  },
  backButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  backButtonLayer: {
    alignItems: 'flex-start',
    left: 0,
    paddingHorizontal: 24,
    position: 'absolute',
    right: 0,
    top: 20,
    zIndex: 10,
  },
  backButtonPressed: {
    opacity: 0.72,
  },
  emptyObject: {
    alignItems: 'center',
    backgroundColor: '#FEFBEC',
    borderRadius: 24,
    height: '100%',
    justifyContent: 'center',
    width: '100%',
  },
  emptyObjectText: {
    color: 'rgba(0, 0, 0, 0.42)',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 18,
  },
  glow: {
    backgroundColor: '#CFF8FF',
    borderRadius: 200,
    height: 360,
    position: 'absolute',
    top: '19%',
    width: 360,
  },
  firePet: {
    height: 128,
    left: 106,
    position: 'absolute',
    top: 106,
    width: 128,
    zIndex: 5,
  },
  energyRing: {
    borderColor: 'rgba(50, 196, 255, 0.36)',
    borderLeftColor: 'rgba(254, 218, 51, 0.72)',
    borderRadius: 128,
    borderRightColor: 'rgba(254, 218, 51, 0.72)',
    borderWidth: 3,
    height: 236,
    position: 'absolute',
    width: 236,
    zIndex: 1,
  },
  notice: {
    backgroundColor: 'rgba(255, 255, 255, 0.74)',
    borderRadius: 999,
    marginTop: 28,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  noticeText: {
    color: 'rgba(0, 0, 0, 0.48)',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 13,
  },
  objectCard: {
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#FEDA33',
    borderRadius: 34,
    borderWidth: 4,
    height: 186,
    justifyContent: 'center',
    padding: 12,
    shadowColor: '#000000',
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    width: 186,
    zIndex: 3,
  },
  objectImage: {
    borderRadius: 24,
    height: '100%',
    width: '100%',
  },
  objectShadow: {
    backgroundColor: 'rgba(47, 36, 22, 0.22)',
    borderRadius: 999,
    bottom: 56,
    height: 18,
    position: 'absolute',
    width: 148,
    zIndex: 1,
  },
  ringDotBottom: {
    backgroundColor: '#32C4FF',
    borderRadius: 999,
    bottom: 17,
    height: 10,
    left: 42,
    position: 'absolute',
    width: 10,
  },
  ringDotTop: {
    backgroundColor: '#FEDA33',
    borderRadius: 999,
    height: 13,
    position: 'absolute',
    right: 38,
    top: 16,
    width: 13,
  },
  screen: {
    alignItems: 'center',
    backgroundColor: '#FEFBEC',
    flex: 1,
    justifyContent: 'center',
    overflow: 'hidden',
    paddingHorizontal: 26,
  },
  soulAbsorbFlash: {
    backgroundColor: 'rgba(255, 216, 77, 0.38)',
    borderColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 46,
    borderWidth: 4,
    height: 186,
    position: 'absolute',
    shadowColor: '#FEDA33',
    shadowOffset: { height: 0, width: 0 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    width: 186,
    zIndex: 4,
  },
  sparkle: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FEDA33',
    borderRadius: 999,
    borderWidth: 2,
    position: 'absolute',
  },
  stage: {
    alignItems: 'center',
    height: 340,
    justifyContent: 'center',
    marginBottom: 34,
    overflow: 'visible',
    width: 340,
  },
  statusDot: {
    backgroundColor: 'rgba(47, 36, 22, 0.16)',
    borderRadius: 999,
    height: 7,
    marginHorizontal: 4,
    width: 7,
  },
  statusDotActive: {
    backgroundColor: '#FEDA33',
    width: 20,
  },
  statusDots: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 20,
    justifyContent: 'center',
    marginTop: 14,
  },
  subtitle: {
    color: 'rgba(0, 0, 0, 0.52)',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 16,
    marginTop: 12,
    textAlign: 'center',
  },
  title: {
    color: '#2F2416',
    fontFamily: CAFE_FONT_FAMILY,
    fontSize: 28,
    lineHeight: 36,
    textAlign: 'center',
  },
});

export default CharacterCreationLoadingScreen;

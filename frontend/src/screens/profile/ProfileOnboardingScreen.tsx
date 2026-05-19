import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Dimensions,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { createProfile } from '../../api/profile/createProfile';
import type { ScreenName } from '../../types/navigation';
import type { CreateProfilePayload } from '../../types/profile';

type ProfileOnboardingScreenProps = {
  navigate: (screen: ScreenName) => void;
};

type GenderOption = 'MALE' | 'FEMALE' | null;
type FocusedInput = 'birthDate' | null;

const TOTAL_STEPS = 3;
const FIRE_MASCOT_IMAGE = require('../../assets/images/mascot/mascot-fire-wave.webp');
const ONBOARDING_BACKGROUND_IMAGE = require('../../assets/images/profile/background_on.webp');
const ONBOARDING_AGE_ICON = require('../../assets/images/profile/onboarding-age.webp');
const ONBOARDING_GENDER_ICON = require('../../assets/images/profile/onboarding-gender.webp');
const ONBOARDING_LANGUAGE_ICON = require('../../assets/images/profile/onboarding-language.webp');
const ONBOARDING_MASCOT_IMAGE = require('../../assets/images/mascot/fire-wave-onboarding.webp');
const ONBOARDING_NAME_ICON = require('../../assets/images/profile/onboarding-name.webp');
const ONBOARDING_NOTICE_ICON = require('../../assets/images/profile/notice.webp');
const LANGUAGE_LONG_SENTENCES_ICON = require('../../assets/images/profile/language-long-sentences.webp');
const LANGUAGE_NATURE_ICON = require('../../assets/images/profile/language-nature.webp');
const LANGUAGE_ONE_WORD_ICON = require('../../assets/images/profile/language-one-word.webp');
const LANGUAGE_SHORT_SENTENCES_ICON = require('../../assets/images/profile/language-short-sentences.webp');
const LANGUAGE_TWO_WORD_ICON = require('../../assets/images/profile/language-two-word.webp');
const SCREEN_HEIGHT = Dimensions.get('screen').height;
const STEP_ITEMS = [
  { step: 1, label: '이름 입력' },
  { step: 2, label: '정보 입력' },
  { step: 3, label: '말하기 수준' },
] as const;
const KEYBOARD_SCROLL_DELAYS = [80, 220, 420, 700, 1000] as const;

export default function ProfileOnboardingScreen({
  navigate,
}: ProfileOnboardingScreenProps) {
  const queryClient = useQueryClient();
  const scrollRef = useRef<ScrollView>(null);
  const birthDateScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const focusedInputRef = useRef<FocusedInput>(null);
  const [step, setStep] = useState(1);
  const [friendName, setFriendName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<GenderOption>(null);
  const [developmentLevel, setDevelopmentLevel] = useState<number | null>(null);
  const [focusedInput, setFocusedInput] = useState<FocusedInput>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const { mutate: createProfileMutation, isPending } = useMutation({
    mutationFn: createProfile,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['profiles'] });
      navigate('ProfileSelect');
    },
  });

  const canGoNextStep1 = useMemo(
    () => friendName.trim().length > 0,
    [friendName],
  );
  const canGoNextStep2 = useMemo(
    () => gender !== null && isValidBirthDate(birthDate.trim()),
    [birthDate, gender],
  );
  const canSubmit = useMemo(
    () => canGoNextStep2 && developmentLevel !== null,
    [canGoNextStep2, developmentLevel],
  );

  const goNext = () => setStep((prev) => Math.min(TOTAL_STEPS, prev + 1));
  const goPrevious = () => setStep((prev) => Math.max(1, prev - 1));

  const scrollToFocusedInput = useCallback((y: number) => {
    KEYBOARD_SCROLL_DELAYS.forEach((delay) => {
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y, animated: true });
      }, delay);
    });
  }, []);

  const scheduleBirthDateScroll = useCallback((delay = 120) => {
    if (birthDateScrollTimerRef.current) {
      clearTimeout(birthDateScrollTimerRef.current);
    }

    birthDateScrollTimerRef.current = setTimeout(() => {
      scrollRef.current?.scrollTo({ y: 160, animated: true });
      birthDateScrollTimerRef.current = null;
    }, delay);
  }, []);

  useEffect(() => {
    const keyboardEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const keyboardSubscription = Keyboard.addListener(keyboardEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      setIsKeyboardVisible(true);
      if (focusedInputRef.current === 'birthDate') {
        scheduleBirthDateScroll();
      }
    });
    const keyboardHideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      if (birthDateScrollTimerRef.current) {
        clearTimeout(birthDateScrollTimerRef.current);
        birthDateScrollTimerRef.current = null;
      }
      scrollRef.current?.scrollTo({ y: 0, animated: false });
      requestAnimationFrame(() => {
        setKeyboardHeight(0);
        setIsKeyboardVisible(false);
        focusedInputRef.current = null;
        setFocusedInput(null);
      });
    });

    return () => {
      if (birthDateScrollTimerRef.current) {
        clearTimeout(birthDateScrollTimerRef.current);
      }
      keyboardSubscription.remove();
      keyboardHideSubscription.remove();
    };
  }, [scheduleBirthDateScroll]);

  const birthDateKeyboardSpacerHeight =
    focusedInput === 'birthDate' && isKeyboardVisible
      ? Math.max(keyboardHeight - 120, 220)
      : 0;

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

  const handleSubmit = () => {
    if (!canSubmit || isPending) {
      return;
    }

    const payload: CreateProfilePayload = {
      name: friendName.trim(),
      birthDate: birthDate.trim(),
      gender,
      developmentLevel,
    };
    createProfileMutation(payload);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-background-base"
      keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
    >
      <View className="flex-1 overflow-hidden">
        <Image
          source={ONBOARDING_BACKGROUND_IMAGE}
          className="absolute left-0 right-0 top-0 w-full"
          resizeMode="cover"
          style={styles.fixedBackground}
        />
        <View className="px-5 pb-2 pt-12">
          <ProgressBar step={step} />
        </View>

        <ScrollView
          ref={scrollRef}
          alwaysBounceVertical={false}
          bounces={false}
          className="flex-1 px-5"
          contentContainerClassName="flex-grow pb-36"
          keyboardShouldPersistTaps="handled"
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
        >
          <MascotSpeechBubble step={step} />

          <View className="mt-6 flex-1">
            {step === 1 && (
              <View
                className="animate-fade-in rounded-[32px] bg-white px-5 py-5"
                style={styles.softCardShadow}
              >
                <View className="mb-5 flex-row items-center">
                  <SectionIcon source={ONBOARDING_NAME_ICON} />
                  <View className="flex-1">
                    <Text className="font-cafe text-xl text-black">
                      불러줄 이름
                    </Text>
                    <Text className="font-cafeAir text-sm leading-5 text-black/50">
                      아이를 다정하게 부를 이름을 적어주세요.
                    </Text>
                  </View>
                </View>

                <View className="relative">
                  <TextInput
                    autoFocus
                    className="rounded-2xl border-2 border-primary bg-white py-4 pl-16 pr-14 font-cafeAir text-lg text-black"
                    maxLength={12}
                    onChangeText={setFriendName}
                    onFocus={() => scrollToFocusedInput(520)}
                    onPressIn={() => scrollToFocusedInput(520)}
                    placeholder="예) 서연이, 지민이"
                    placeholderTextColor="#C7C7CC"
                    style={styles.nameInput}
                    value={friendName}
                  />
                  <View className="absolute left-6 top-5">
                    <SmileIcon />
                  </View>
                  <View className="absolute right-4 top-5">
                    <SparkleIcon />
                  </View>
                </View>

                <View className="mt-5 flex-row items-center rounded-2xl bg-[#FFF7DE] px-4 py-4">
                  <Image
                    source={ONBOARDING_NOTICE_ICON}
                    className="mr-2 h-10 w-10"
                    resizeMode="contain"
                  />
                  <View className="flex-1">
                    <Text
                      adjustsFontSizeToFit
                      className="font-cafe text-sm leading-5 text-black"
                      numberOfLines={1}
                    >
                      아이만의 특별한 별명이나 애칭도 좋아요!
                    </Text>
                    <Text className="mt-1 font-cafeAir text-xs leading-4 text-black/45">
                      예) 서연이, 연이, 아가
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {step === 2 && (
              <View
                className="animate-fade-in rounded-[32px] bg-white px-5 py-5"
                style={styles.softCardShadow}
              >
                <View>
                  <View className="flex-row items-center">
                    <SectionIcon source={ONBOARDING_GENDER_ICON} />
                    <View className="flex-1">
                      <Text className="font-cafe text-xl text-black">성별</Text>
                      <Text className="font-cafeAir text-sm leading-5 text-black/50">
                        아이의 성별을 선택해주세요.
                      </Text>
                    </View>
                  </View>
                  <View className="mt-4 flex-row gap-3">
                    <SelectionCard
                      active={gender === 'FEMALE'}
                      label="여자아이"
                      onPress={() => setGender('FEMALE')}
                    />
                    <SelectionCard
                      active={gender === 'MALE'}
                      label="남자아이"
                      onPress={() => setGender('MALE')}
                    />
                  </View>
                </View>

                <View className="mt-7">
                  <View className="flex-row items-center">
                    <SectionIcon source={ONBOARDING_AGE_ICON} />
                    <View className="flex-1">
                      <Text className="font-cafe text-xl text-black">
                        생년월일
                      </Text>
                      <Text className="font-cafeAir text-sm leading-5 text-black/50">
                        아이의 연령에 맞는 대화를 준비할게요.
                      </Text>
                    </View>
                  </View>
                  <TextInput
                    keyboardType="number-pad"
                    className="mt-5 rounded-2xl border-2 border-primary bg-white px-6 py-4 font-cafeAir text-lg text-black"
                    maxLength={10}
                    onChangeText={handleBirthDateChange}
                    onBlur={() => {
                      focusedInputRef.current = null;
                    }}
                    onFocus={() => {
                      focusedInputRef.current = 'birthDate';
                      setFocusedInput('birthDate');
                    }}
                    onPressIn={() => {
                      focusedInputRef.current = 'birthDate';
                      setFocusedInput('birthDate');
                      scheduleBirthDateScroll(260);
                    }}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor="#A1A1AA"
                    style={styles.nameInput}
                    value={birthDate}
                  />
                  <View className="mt-5 flex-row items-center rounded-2xl bg-[#FFF7DE] px-4 py-4">
                    <Image
                      source={ONBOARDING_NOTICE_ICON}
                      className="mr-3 h-10 w-10"
                      resizeMode="contain"
                    />
                    <View className="flex-1">
                      <Text className="font-cafe text-sm leading-5 text-black">
                        정확한 생년월일을 입력하면
                      </Text>
                      <Text className="font-cafe text-sm leading-5 text-black">
                        더 맞춤형 대화를 할 수 있어요!
                      </Text>
                    </View>
                    <View className="ml-2 opacity-70">
                      <SparkleIcon />
                    </View>
                  </View>
                </View>
              </View>
            )}

            {step === 3 && (
              <View
                className="animate-fade-in rounded-[32px] bg-white px-5 py-5"
                style={styles.softCardShadow}
              >
                <View className="flex-row items-center">
                  <SectionIcon source={ONBOARDING_LANGUAGE_ICON} />
                  <View className="flex-1">
                    <Text className="font-cafe text-xl text-black">
                      말하기 수준
                    </Text>
                    <Text className="font-cafeAir text-sm leading-5 text-black/50">
                      아이의 현재 말하기 수준을 선택해주세요.
                    </Text>
                  </View>
                </View>
                <View className="mt-5 gap-3">
                  {DEVELOPMENT_LEVEL_OPTION_ROWS.map((row, rowIndex) => (
                    <View key={rowIndex} className="flex-row gap-3">
                      {row.map((option) => (
                        <Pressable
                          key={option.value}
                          accessibilityRole="button"
                          className={`flex-1 items-center justify-center rounded-2xl border-2 bg-white px-3 py-3 ${
                            developmentLevel === option.value
                              ? 'border-primary'
                              : 'border-transparent'
                          }`}
                          onPress={() => setDevelopmentLevel(option.value)}
                          style={styles.selectionCardShadow}
                        >
                          <Image
                            source={option.icon}
                            resizeMode="contain"
                            style={styles.languageOptionIcon}
                          />
                          <Text
                            className={`text-center font-cafeAir text-sm leading-5 ${
                              developmentLevel === option.value
                                ? 'text-black'
                                : 'text-black/80'
                            }`}
                          >
                            {option.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  ))}
                </View>
                <View className="mt-5 flex-row items-center rounded-2xl bg-[#FFF7DE] px-4 py-4">
                  <Image
                    source={ONBOARDING_NOTICE_ICON}
                    className="mr-3 h-10 w-10"
                    resizeMode="contain"
                  />
                  <View className="flex-1">
                    <Text className="font-cafe text-sm leading-5 text-black">
                      정확한 말하기 수준을 선택하면
                    </Text>
                    <Text className="font-cafe text-sm leading-5 text-black">
                      더 맞춤형 대화를 할 수 있어요!
                    </Text>
                  </View>
                  <View className="ml-2 opacity-70">
                    <SparkleIcon />
                  </View>
                </View>
              </View>
            )}
          </View>

          <View className="mt-8 flex-row gap-3">
            {step > 1 ? (
              <View className="flex-1">
                <ActionButton
                  label="이전"
                  onPress={goPrevious}
                  variant="secondary"
                />
              </View>
            ) : (
              <View className="flex-1">
                <ActionButton
                  label="취소"
                  onPress={() => navigate('ProfileSelect')}
                  variant="secondary"
                />
              </View>
            )}

            <View className="flex-[2]">
              {step < 3 ? (
                <ActionButton
                  disabled={
                    (step === 1 && !canGoNextStep1) ||
                    (step === 2 && !canGoNextStep2)
                  }
                  label="다음"
                  onPress={goNext}
                  variant="primary"
                />
              ) : (
                <ActionButton
                  disabled={!canSubmit || isPending}
                  label={isPending ? '생성 중...' : '시작하기'}
                  onPress={handleSubmit}
                  variant="primary"
                />
              )}
            </View>
          </View>

          {step === 2 && focusedInput === 'birthDate' ? (
            <View style={{ height: birthDateKeyboardSpacerHeight }} />
          ) : null}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

function ProgressBar({ step }: { step: number }) {
  const activeIndex = Math.max(0, Math.min(step - 1, STEP_ITEMS.length - 1));
  const activeLineWidth: `${number}%` =
    activeIndex === 0
      ? '9%'
      : `${(activeIndex / (STEP_ITEMS.length - 1)) * 100}%`;

  return (
    <View className="rounded-3xl bg-white px-5 py-2" style={styles.stepCard}>
      <View className="relative mx-4 justify-center" style={styles.stepTrack}>
        <View style={styles.stepDottedLine} />
        <View
          className="absolute left-0 rounded-full bg-primary"
          style={[styles.stepActiveLine, { width: activeLineWidth }]}
        />

        <View className="flex-row items-center justify-between">
          {STEP_ITEMS.map((item, index) => {
            const isActive = index === activeIndex;
            const isDone = index < activeIndex;

            return (
              <View key={item.step} className="w-20 items-center">
                {isActive ? (
                  <Image
                    source={FIRE_MASCOT_IMAGE}
                    style={styles.stepMascot}
                    resizeMode="contain"
                  />
                ) : null}
                <View
                  className="items-center justify-center rounded-full"
                  style={[
                    styles.stepCircle,
                    isActive || isDone
                      ? styles.activeStepCircle
                      : styles.inactiveStepCircle,
                  ]}
                >
                  <Text
                    className={`font-cafe text-sm ${
                      isActive || isDone ? 'text-white' : 'text-black/35'
                    }`}
                  >
                    {item.step}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <View className="mx-4 flex-row justify-between">
        {STEP_ITEMS.map((item, index) => {
          const isActive = index === activeIndex;

          return (
            <View key={item.step} className="w-20 items-center">
              <Text
                className={`text-center font-cafe text-xs ${
                  isActive ? 'text-primary' : 'text-black/35'
                }`}
              >
                {item.label}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function MascotSpeechBubble({ step }: { step: number }) {
  const isInfoStep = step === 2;
  const messages = [
    <>
      안녕! 난 <Text className="font-cafe text-[#168FEF]">빼꼼이</Text>야.{'\n'}
      우리 친구의 이름은 뭐야?
    </>,
    <>
      좋아! 예쁜 이름이네.{'\n'}
      친구에 대해 더 알려줄래?
    </>,
    <>
      친구가 지금 얼마나{'\n'}
      이야기 할 수 있는지 알려줘!
    </>,
  ];

  return (
    <View className={`mt-4 ${isInfoStep ? 'items-end' : 'items-start'}`}>
      <Image
        source={ONBOARDING_MASCOT_IMAGE}
        style={[
          styles.speechMascot,
          isInfoStep ? styles.speechMascotRight : undefined,
        ]}
        resizeMode="contain"
      />
      <View
        className="relative items-center justify-center bg-white px-6 py-5"
        style={[
          styles.speechCard,
          styles.speechBubbleBox,
          isInfoStep ? styles.speechBubbleRight : undefined,
        ]}
      >
        <Text className="text-center font-cafe text-lg leading-8 text-black">
          {messages[step - 1]}
        </Text>
        <View
          style={[
            styles.speechTail,
            isInfoStep ? styles.speechTailLeft : undefined,
          ]}
        />
      </View>
    </View>
  );
}

function SectionIcon({ source }: { source: number }) {
  return (
    <Image
      source={source}
      className="mr-4 h-11 w-11"
      resizeMode="contain"
    />
  );
}

function SmileIcon() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={9} fill="none" stroke="#D9D9D9" strokeWidth={2} />
      <Circle cx={8.5} cy={10} r={1.1} fill="#D9D9D9" />
      <Circle cx={15.5} cy={10} r={1.1} fill="#D9D9D9" />
      <Path
        d="M8 14.2C8.9 16 10.2 17 12 17s3.1-1 4-2.8"
        fill="none"
        stroke="#D9D9D9"
        strokeLinecap="round"
        strokeWidth={2}
      />
    </Svg>
  );
}

function SparkleIcon() {
  return (
    <Svg width={28} height={28} viewBox="0 0 28 28">
      <Path
        d="M13.1 3.8l2.8 6.1 6.6.7-4.9 4.6 1.3 6.6-5.8-3.3-5.8 3.3 1.3-6.6-4.9-4.6 6.6-.7 2.8-6.1z"
        fill="#F8D33A"
      />
      <Path
        d="M22.5 3.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2z"
        fill="#F8D33A"
      />
    </Svg>
  );
}

function SelectionCard({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      className={`flex-1 items-center justify-center rounded-2xl border-2 py-3 ${
        active ? 'border-primary bg-[#FFFDF0]' : 'border-transparent bg-white'
      }`}
      onPress={onPress}
      style={styles.selectionCardShadow}
    >
      <Text className={`font-cafe text-base ${active ? 'text-black' : 'text-black/70'}`}>
        {label}
      </Text>
    </Pressable>
  );
}

function ActionButton({
  label,
  onPress,
  variant,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant: 'primary' | 'secondary';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      className={`items-center justify-center rounded-[28px] py-4 shadow-sm ${
        disabled
          ? 'bg-background-gray'
          : variant === 'primary'
            ? 'bg-button-yellow'
            : 'bg-white'
      }`}
      disabled={disabled}
      onPress={onPress}
    >
      <Text
        className={`font-cafe text-xl ${
          disabled
            ? 'text-black/30'
            : variant === 'primary'
              ? 'text-black'
              : 'text-black/80'
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const DEVELOPMENT_LEVEL_OPTIONS = [
  {
    value: 1,
    label: '옹알이와\n한 단어를 말해요.',
    icon: LANGUAGE_ONE_WORD_ICON,
  },
  {
    value: 2,
    label: '두세 단어를\n이어서 말해요.',
    icon: LANGUAGE_TWO_WORD_ICON,
  },
  {
    value: 3,
    label: '짧은 문장으로\n이야기 해요.',
    icon: LANGUAGE_SHORT_SENTENCES_ICON,
  },
  {
    value: 4,
    label: '긴 문장으로 말할 수 있어요.',
    icon: LANGUAGE_LONG_SENTENCES_ICON,
  },
  {
    value: 5,
    label: '자연스럽게 대화해요',
    icon: LANGUAGE_NATURE_ICON,
  },
] as const;

const DEVELOPMENT_LEVEL_OPTION_ROWS = [
  DEVELOPMENT_LEVEL_OPTIONS.slice(0, 3),
  DEVELOPMENT_LEVEL_OPTIONS.slice(3),
] as const;

const styles = StyleSheet.create({
  activeStepCircle: {
    backgroundColor: '#F8D33A',
    borderColor: '#F8D33A',
    borderWidth: 2,
    elevation: 4,
    shadowColor: '#F6C728',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
  },
  fixedBackground: {
    height: SCREEN_HEIGHT,
  },
  inactiveStepCircle: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D6D6D6',
    borderWidth: 2,
  },
  languageOptionIcon: {
    height: 58,
    marginBottom: 8,
    marginTop: -2,
    width: 58,
  },
  nameInput: {
    elevation: 2,
    shadowColor: '#F6C728',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  selectionCardShadow: {
    elevation: 5,
    shadowColor: '#E6D098',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
  },
  softCardShadow: {
    elevation: 4,
    shadowColor: '#E6D098',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
  speechCard: {
    elevation: 4,
    shadowColor: '#E6D098',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
  speechBubbleBox: {
    borderRadius: 36,
    width: '76%',
  },
  speechBubbleRight: {
    alignSelf: 'flex-end',
  },
  speechMascot: {
    height: 92,
    marginBottom: -18,
    marginLeft: 4,
    width: 92,
    zIndex: 10,
  },
  speechMascotRight: {
    marginLeft: 0,
    marginRight: 4,
  },
  speechTail: {
    backgroundColor: '#FFFFFF',
    bottom: -12,
    height: 28,
    position: 'absolute',
    right: 34,
    transform: [{ rotate: '45deg' }],
    width: 28,
  },
  speechTailLeft: {
    left: 34,
    right: undefined,
  },
  stepActiveLine: {
    height: 2,
    top: 11,
  },
  stepCard: {
    elevation: 4,
    shadowColor: '#E6D098',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
  },
  stepCircle: {
    borderRadius: 12,
    height: 24,
    width: 24,
  },
  stepDottedLine: {
    borderColor: '#E5E5E5',
    borderStyle: 'dotted',
    borderTopWidth: 2,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 11,
  },
  stepMascot: {
    height: 34,
    position: 'absolute',
    top: -25,
    width: 34,
  },
  stepTrack: {
    height: 24,
  },
});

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

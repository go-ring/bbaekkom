import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  AppState,
  type AppStateStatus,
  BackHandler,
  Easing,
  Image,
  Platform,
  type ImageSourcePropType,
  StatusBar,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  launchImageLibrary,
  type Asset,
  type ImagePickerResponse,
} from 'react-native-image-picker';
import BootSplash from 'react-native-bootsplash';
import { updatePin } from './src/api/profile/updatePin';
import QueryProvider from './src/app/providers/QueryProvider';
import {
  playBackgroundMusic,
  preloadBackgroundMusicAssets,
  stopBackgroundMusic,
  stopBackgroundMusicImmediately,
  type BackgroundMusicTrack,
} from './src/audio/backgroundMusic';
import BottomBar from './src/components/BottomBar';
import NewUserPinSetupModal from './src/components/auth/NewUserPinSetupModal';
import ImageUploadModal from './src/components/ImageUploadModal';
import { initializeGoogleSignIn } from './src/lib/google';
import { initializeKakao } from './src/lib/kakao';
import { setKeepScreenAwakeEnabled } from './src/native/keepAwake';
import LoginScreen from './src/screens/auth/LoginScreen';
import CollectionScreen from './src/screens/collection/CollectionScreen';
import ConversationScreen from './src/screens/conversation/ConversationScreen';
import HomeScreen from './src/screens/home/HomeScreen';
import ObjectInAppCameraScreen from './src/screens/object-photo/ObjectInAppCameraScreen';
import ObjectPhotoConfirmScreen from './src/screens/object-photo/ObjectPhotoConfirmScreen';
import ProfileOnboardingScreen from './src/screens/profile/ProfileOnboardingScreen';
import ProfileScreen from './src/screens/profile/ProfileScreen';
import ProfileSettingsScreen from './src/screens/profile/ProfileSettingsScreen';
import ProfileSelectScreen from './src/screens/profile/ProfileSelectScreen';
import ReportScreen from './src/screens/report/ReportScreen';
import ChatDetailScreen from './src/screens/report/ChatDetailScreen';
import ChatReportDetailScreen from './src/screens/report/ChatReportDetailScreen';
import WeeklyReportDetailScreen from './src/screens/report/WeeklyReportDetailScreen';
import SettingsScreen from './src/screens/settings/SettingsScreen';
import {
  bootstrapAuthSession,
  markAuthSessionUnauthenticated,
} from './src/services/authBootstrap';
import { useAudioSettingsStore } from './src/store/useAudioSettingsStore';
import { type AuthStatus, useAuthStore } from './src/store/useAuthStore';
import { useImageUploadModalStore } from './src/store/useImageUploadModalStore';
import { useObjectPhotoStore } from './src/store/useObjectPhotoStore';
import type { ReportVisibleMonth } from './src/types/report';
import type { ScreenName } from './src/types/navigation';
import { validateImageAsset } from './src/utils/imageValidation';

const BOOTSPLASH_LOGO = require('./assets/bootsplash/logo.png');
const BOOTSPLASH_BACKGROUND = '#FEFBEC';
const ONBOARDING_LOADING_MASCOT = require('./src/assets/images/mascot/fire-wave-onboarding.webp');
const ONBOARDING_IMAGE_ASSETS: ImageSourcePropType[] = [
  require('./src/assets/images/profile/background_on.webp'),
  require('./src/assets/images/profile/onboarding-age.webp'),
  require('./src/assets/images/profile/onboarding-gender.webp'),
  require('./src/assets/images/profile/onboarding-language.webp'),
  require('./src/assets/images/profile/onboarding-name.webp'),
  require('./src/assets/images/profile/notice.webp'),
  require('./src/assets/images/profile/language-long-sentences.webp'),
  require('./src/assets/images/profile/language-nature.webp'),
  require('./src/assets/images/profile/language-one-word.webp'),
  require('./src/assets/images/profile/language-short-sentences.webp'),
  require('./src/assets/images/profile/language-two-word.webp'),
  ONBOARDING_LOADING_MASCOT,
];
const ONBOARDING_LOADING_MIN_MS = 700;
const APP_EXIT_BACK_PRESS_INTERVAL_MS = 2000;
const ROOT_BACK_EXIT_SCREENS: ScreenName[] = [
  'Home',
  'Collection',
  'Report',
  'Profile',
];
const STARTUP_IMAGE_ASSETS: ImageSourcePropType[] = [
  BOOTSPLASH_LOGO,
  require('./src/assets/images/conversation/micIcon.png'),
  require('./src/assets/images/conversation/micMuteICon.png'),
  require('./src/assets/images/report/background.webp'),
  require('./src/assets/images/report/bear-pin.webp'),
  require('./src/assets/images/report/bear.webp'),
  require('./src/assets/images/report/bubble.webp'),
  require('./src/assets/images/report/chat-count-card.webp'),
  require('./src/assets/images/report/chat-time-card.webp'),
  require('./src/assets/images/report/expression-of-emotion.webp'),
  require('./src/assets/images/report/feeling-of-need.webp'),
  require('./src/assets/images/report/highlights.webp'),
  require('./src/assets/images/report/message.webp'),
  require('./src/assets/images/report/message2.webp'),
  require('./src/assets/images/report/situation.webp'),
  require('./src/assets/images/report/table-of-conversation.webp'),
  require('./src/assets/images/report/table-of-emotion.webp'),
  require('./src/assets/images/report/table-of-expression.webp'),
  require('./src/assets/images/report/table-of-growth.webp'),
  require('./src/assets/images/report/table-of-toy.webp'),
  require('./src/assets/images/report/table-of-word.webp'),
  require('./src/assets/images/webp/home/camera.webp'),
  require('./src/assets/images/webp/auth/loginImage.webp'),
  require('./src/assets/images/webp/collection/backgound.webp'),
  ...ONBOARDING_IMAGE_ASSETS,
  require('./src/assets/images/mascot/bear-book.webp'),
  require('./src/assets/images/mascot/happy_bbaekkom.webp'),
  require('./src/assets/images/mascot/mascot-fire-wave.webp'),
  require('./src/assets/images/mascot/mascot-teacher-card.webp'),
  require('./src/assets/images/mascot/mascot-teacher-report.webp'),
  require('./src/assets/images/mascot/mascot-bear-peek-loading.png'),
  require('./src/assets/images/mascot/mascot-fire-wave-loading.png'),
  require('./src/assets/images/brand/appLogo.png'),
  require('./src/assets/images/modal/image/photoButton.png'),
  require('./src/assets/images/modal/image/uploadButton.png'),
  require('./src/assets/conversation/wave_hand.png'),
  require('./src/assets/conversation/pop_smoke.png'),
  require('./src/assets/images/webp/conversation/house.webp'),
  require('./src/assets/conversation/bubble.png'),
];

function App() {
  useEffect(() => {
    initializeGoogleSignIn();
    initializeKakao();
  }, []);

  return (
    <SafeAreaProvider>
      <QueryProvider>
        <StatusBar
          backgroundColor="#FFFFFF"
          barStyle="dark-content"
          hidden={false}
          translucent={false}
        />
        <AppContent />
      </QueryProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const [isStartupReady, setIsStartupReady] = useState(false);
  const [isAppForeground, setIsAppForeground] = useState(
    AppState.currentState === 'active',
  );
  const [needsPinSetup, setNeedsPinSetup] = useState(false);
  const [isPinSaving, setIsPinSaving] = useState(false);
  const [pinErrorMessage, setPinErrorMessage] = useState('');
  const [authNoticeMessage, setAuthNoticeMessage] = useState('');
  const [activeScreen, setActiveScreen] = useState<ScreenName>('Login');
  const [previousScreen, setPreviousScreen] = useState<ScreenName | null>(null);
  const [reportSelectedDate, setReportSelectedDate] = useState(() =>
    toDateKey(new Date()),
  );
  const [reportVisibleMonth, setReportVisibleMonth] =
    useState<ReportVisibleMonth>(() => getVisibleMonth(new Date()));
  const [selectedWeeklyReportId, setSelectedWeeklyReportId] = useState<
    number | null
  >(null);
  const [selectedChatSessionId, setSelectedChatSessionId] = useState<
    string | null
  >(null);
  const [cameraBackScreen, setCameraBackScreen] = useState<ScreenName>('Home');
  const [isConversationLoading, setIsConversationLoading] = useState(false);
  const [isOnboardingPreparing, setIsOnboardingPreparing] = useState(false);
  const onboardingPrepareAttemptRef = useRef(0);
  const lastRootBackPressAtRef = useRef(0);
  const rootBackPressResetTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);
  const authStatus = useAuthStore((state) => state.authStatus);
  const unauthenticatedReason = useAuthStore(
    (state) => state.unauthenticatedReason,
  );
  const closeImageUploadModal = useImageUploadModalStore(
    (state) => state.close,
  );
  const isImageUploadModalOpen = useImageUploadModalStore(
    (state) => state.isOpen,
  );
  const setSelectedImage = useObjectPhotoStore(
    (state) => state.setSelectedImage,
  );
  const loadAudioSettings = useAudioSettingsStore(
    (state) => state.loadAudioSettings,
  );

  useEffect(() => {
    loadAudioSettings().catch(() => undefined);
  }, [loadAudioSettings]);

  useEffect(() => {
    const handleAppBackground = () => {
      setIsAppForeground(false);
      setKeepScreenAwakeEnabled(false);
      stopBackgroundMusicImmediately();
    };

    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === 'active') {
        setIsAppForeground(true);
        return;
      }

      handleAppBackground();
    };

    const appStateSubscription = AppState.addEventListener(
      'change',
      handleAppStateChange,
    );
    const appBlurSubscription = AppState.addEventListener(
      'blur',
      handleAppBackground,
    );
    const appFocusSubscription = AppState.addEventListener('focus', () => {
      if (AppState.currentState === 'active') {
        setIsAppForeground(true);
      }
    });

    return () => {
      appStateSubscription.remove();
      appBlurSubscription.remove();
      appFocusSubscription.remove();
    };
  }, []);

  useEffect(() => {
    setKeepScreenAwakeEnabled(
      isAppForeground && activeScreen === 'Conversation',
    );

    return () => {
      setKeepScreenAwakeEnabled(false);
    };
  }, [activeScreen, isAppForeground]);

  useEffect(() => {
    lastRootBackPressAtRef.current = 0;

    if (rootBackPressResetTimeoutRef.current) {
      clearTimeout(rootBackPressResetTimeoutRef.current);
      rootBackPressResetTimeoutRef.current = null;
    }
  }, [activeScreen]);

  useEffect(() => {
    setKeepScreenAwakeEnabled(
      isAppForeground && activeScreen === 'Conversation',
    );

    return () => {
      setKeepScreenAwakeEnabled(false);
    };
  }, [activeScreen, isAppForeground]);

  useEffect(() => {
    let isMounted = true;

    const prepareApp = async () => {
      try {
        const [result] = await Promise.all([
          bootstrapAuthSession(),
          preloadImageAssets(STARTUP_IMAGE_ASSETS),
          preloadBackgroundMusicAssets(),
        ]);

        if (!isMounted) {
          return;
        }

        if (result.status === 'authenticated') {
          setActiveScreen('ProfileSelect');

          if (!result.hasPin) {
            setPinErrorMessage('');
            setNeedsPinSetup(true);
          }
        } else {
          markAuthSessionUnauthenticated();
        }

        setIsStartupReady(true);
      } catch (error) {
        console.log('앱 초기 리소스 로딩 실패:', error);

        if (!isMounted) {
          return;
        }

        markAuthSessionUnauthenticated();
        setIsStartupReady(true);
      }
    };

    prepareApp();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (authStatus !== 'unauthenticated') {
      return;
    }

    setNeedsPinSetup(false);
    setPinErrorMessage('');
    if (activeScreen !== 'Login' && unauthenticatedReason === 'expired') {
      setAuthNoticeMessage(
        '로그인 정보가 만료되었습니다. 다시 로그인해 주세요.',
      );
    } else {
      setAuthNoticeMessage('');
    }
    setActiveScreen('Login');
    setSelectedWeeklyReportId(null);
    setSelectedChatSessionId(null);
  }, [activeScreen, authStatus, unauthenticatedReason]);

  useEffect(() => {
    if (!isAppForeground) {
      stopBackgroundMusicImmediately();
      return;
    }

    const nextTrack = getBackgroundMusicTrack({
      activeScreen,
      authStatus,
      isConversationLoading,
      isStartupReady,
    });

    if (!nextTrack) {
      stopBackgroundMusic();
      return;
    }

    playBackgroundMusic(nextTrack);
  }, [
    activeScreen,
    authStatus,
    isAppForeground,
    isConversationLoading,
    isStartupReady,
  ]);

  const handleLogin = () => {
    setAuthNoticeMessage('');
    setPreviousScreen(activeScreen);
    setActiveScreen('ProfileSelect');
  };

  const prepareProfileOnboarding = useCallback(
    async (fromScreen: ScreenName) => {
      const attemptId = onboardingPrepareAttemptRef.current + 1;
      onboardingPrepareAttemptRef.current = attemptId;

      setPreviousScreen(fromScreen);
      setIsConversationLoading(false);
      setIsOnboardingPreparing(true);

      await wait(ONBOARDING_LOADING_MIN_MS);

      if (onboardingPrepareAttemptRef.current !== attemptId) {
        return;
      }

      setActiveScreen('ProfileOnboarding');
      setIsOnboardingPreparing(false);
    },
    [],
  );

  const navigate = useCallback(
    (screen: ScreenName) => {
      if (authStatus !== 'authenticated' && screen !== 'Login') {
        setPreviousScreen(activeScreen);
        setActiveScreen('Login');
        return;
      }

      if (screen === 'ProfileOnboarding') {
        prepareProfileOnboarding(activeScreen).catch(() => undefined);
        return;
      }

      onboardingPrepareAttemptRef.current += 1;
      setIsOnboardingPreparing(false);
      setPreviousScreen(activeScreen);
      setIsConversationLoading(false);
      setActiveScreen(screen);
    },
    [activeScreen, authStatus, prepareProfileOnboarding],
  );

  const goBack = useCallback(() => {
    navigate(
      previousScreen && previousScreen !== 'Login' ? previousScreen : 'Profile',
    );
  }, [navigate, previousScreen]);
  const canGoBackFromProfileSelect =
    previousScreen !== null && previousScreen !== 'Login';

  useEffect(() => {
    const handleRootBackExitPress = () => {
      const now = Date.now();

      if (
        now - lastRootBackPressAtRef.current <=
        APP_EXIT_BACK_PRESS_INTERVAL_MS
      ) {
        stopBackgroundMusicImmediately();
        BackHandler.exitApp();
        return;
      }

      lastRootBackPressAtRef.current = now;

      if (Platform.OS === 'android') {
        ToastAndroid.show(
          '한 번 더 누르면 앱이 종료됩니다.',
          ToastAndroid.SHORT,
        );
      }

      if (rootBackPressResetTimeoutRef.current) {
        clearTimeout(rootBackPressResetTimeoutRef.current);
      }

      rootBackPressResetTimeoutRef.current = setTimeout(() => {
        lastRootBackPressAtRef.current = 0;
        rootBackPressResetTimeoutRef.current = null;
      }, APP_EXIT_BACK_PRESS_INTERVAL_MS);
    };

    const handleHardwareBackPress = () => {
      if (!isStartupReady || authStatus === 'checking') {
        return true;
      }

      if (isImageUploadModalOpen) {
        closeImageUploadModal();
        return true;
      }

      if (needsPinSetup || isPinSaving || isOnboardingPreparing) {
        return true;
      }

      if (ROOT_BACK_EXIT_SCREENS.includes(activeScreen)) {
        handleRootBackExitPress();
        return true;
      }

      switch (activeScreen) {
        case 'Conversation':
          navigate('Home');
          return true;
        case 'ObjectPhotoConfirm':
          goBack();
          return true;
        case 'ObjectInAppCamera':
          navigate(cameraBackScreen);
          return true;
        case 'WeeklyReportDetail':
        case 'ChatReportDetail':
          navigate('Report');
          return true;
        case 'ChatDetail':
          navigate('ChatReportDetail');
          return true;
        case 'ProfileSettings':
        case 'Settings':
          navigate('Profile');
          return true;
        case 'ProfileOnboarding':
          navigate('ProfileSelect');
          return true;
        case 'ProfileSelect':
          if (canGoBackFromProfileSelect) {
            goBack();
            return true;
          }

          handleRootBackExitPress();
          return true;
        case 'Login':
          return true;
        default:
          return true;
      }
    };

    const backSubscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleHardwareBackPress,
    );

    return () => {
      backSubscription.remove();

      if (rootBackPressResetTimeoutRef.current) {
        clearTimeout(rootBackPressResetTimeoutRef.current);
        rootBackPressResetTimeoutRef.current = null;
      }
    };
  }, [
    activeScreen,
    authStatus,
    cameraBackScreen,
    canGoBackFromProfileSelect,
    closeImageUploadModal,
    goBack,
    isImageUploadModalOpen,
    isOnboardingPreparing,
    isPinSaving,
    isStartupReady,
    needsPinSetup,
    navigate,
  ]);

  const handleSubmitPin = async (pin: string) => {
    if (isPinSaving) {
      return;
    }

    setPinErrorMessage('');
    setIsPinSaving(true);

    try {
      await updatePin(pin);
      setNeedsPinSetup(false);
      navigate('ProfileSelect');
    } catch {
      setPinErrorMessage('PIN을 저장하지 못했어요. 잠시 후 다시 시도해주세요.');
    } finally {
      setIsPinSaving(false);
    }
  };

  const handleTabPress = (screen: ScreenName) => {
    if (screen === 'Report') {
      const today = new Date();
      setReportSelectedDate(toDateKey(today));
      setReportVisibleMonth(getVisibleMonth(today));
      setSelectedWeeklyReportId(null);
      setSelectedChatSessionId(null);
    }

    navigate(screen);
  };

  const showBottomBar =
    activeScreen !== 'Login' &&
    activeScreen !== 'ProfileSelect' &&
    activeScreen !== 'Conversation' &&
    activeScreen !== 'ProfileOnboarding' &&
    activeScreen !== 'ObjectInAppCamera' &&
    activeScreen !== 'ObjectPhotoConfirm' &&
    activeScreen !== 'WeeklyReportDetail' &&
    activeScreen !== 'ChatReportDetail' &&
    activeScreen !== 'ChatDetail' &&
    activeScreen !== 'ProfileSettings' &&
    !isOnboardingPreparing &&
    !isConversationLoading;

  const handleSelectedImage = async (image: Asset) => {
    try {
      const validation = await validateImageAsset(image);

      if (!validation.isValid) {
        Alert.alert('이미지 선택 실패', validation.message);
        return;
      }

      setSelectedImage({
        ...image,
        type: validation.mimeType,
      });
      navigate('ObjectPhotoConfirm');
    } catch {
      Alert.alert(
        '이미지 선택 실패',
        '이미지 파일을 확인하지 못했어요. 다시 선택해 주세요.',
      );
    }
  };

  const handleImagePickerResponse = async (result: ImagePickerResponse) => {
    if (result.didCancel) {
      return;
    }

    if (result.errorCode) {
      Alert.alert('이미지 선택 실패', '이미지를 선택하지 못했어요.');
      return;
    }

    const image = result.assets?.[0];

    if (!image?.uri) {
      Alert.alert('이미지 선택 실패', '선택한 이미지 정보를 찾지 못했어요.');
      return;
    }

    await handleSelectedImage(image);
  };

  const handleCameraPress = () => {
    closeImageUploadModal();
    setCameraBackScreen('Home');
    navigate('ObjectInAppCamera');
  };

  const handleImageUploadPress = async () => {
    closeImageUploadModal();

    const result = await launchImageLibrary({
      mediaType: 'photo',
      selectionLimit: 1,
    });

    await handleImagePickerResponse(result);
  };

  if (!isStartupReady || authStatus === 'checking') {
    return <BootLoadingScreen />;
  }

  return (
    <SafeAreaView className="flex-1 bg-white" edges={['top', 'bottom']}>
      <View className="flex-1">
        <View className="flex-1">
          {isOnboardingPreparing ? (
            <OnboardingLoadingScreen />
          ) : (
            <CurrentScreen
              screen={activeScreen}
              navigate={navigate}
              onConversationLoadingChange={setIsConversationLoading}
              goBack={goBack}
              canGoBackFromProfileSelect={canGoBackFromProfileSelect}
              onLogin={handleLogin}
              authNoticeMessage={authNoticeMessage}
              reportSelectedDate={reportSelectedDate}
              reportVisibleMonth={reportVisibleMonth}
              selectedChatSessionId={selectedChatSessionId}
              selectedWeeklyReportId={selectedWeeklyReportId}
              cameraBackScreen={cameraBackScreen}
              onChatReportPress={(chatSessionId) => {
                setSelectedChatSessionId(chatSessionId);
                navigate('ChatReportDetail');
              }}
              onChatDetailPress={(chatSessionId) => {
                setSelectedChatSessionId(chatSessionId);
                navigate('ChatDetail');
              }}
              onChangeReportSelectedDate={setReportSelectedDate}
              onChangeReportVisibleMonth={setReportVisibleMonth}
              onReportBack={() => navigate('Report')}
              onWeeklyReportPress={(reportId) => {
                setSelectedWeeklyReportId(reportId);
                navigate('WeeklyReportDetail');
              }}
              onObjectCaptureUploadPress={handleImageUploadPress}
              onObjectCaptureImageSelected={handleSelectedImage}
            />
          )}
        </View>
        {showBottomBar && (
          <BottomBar
            activeScreen={
              activeScreen === 'Settings' ? 'Profile' : activeScreen
            }
            onTabPress={handleTabPress}
          />
        )}
        <ImageUploadModal
          visible={isImageUploadModalOpen}
          onCameraPress={handleCameraPress}
          onClose={closeImageUploadModal}
          onUploadPress={handleImageUploadPress}
        />
        <NewUserPinSetupModal
          errorMessage={pinErrorMessage}
          isSaving={isPinSaving}
          onSubmit={handleSubmitPin}
          visible={needsPinSetup}
        />
      </View>
    </SafeAreaView>
  );
}

async function preloadImageAssets(sources: ImageSourcePropType[]) {
  await Promise.allSettled(
    sources.map((source) => {
      const resolvedAsset = Image.resolveAssetSource(source);

      if (!resolvedAsset?.uri) {
        return Promise.resolve(false);
      }

      return Image.prefetch(resolvedAsset.uri);
    }),
  );
}

function wait(duration: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, duration);
  });
}

function BootLoadingScreen() {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    BootSplash.hide({ fade: false });

    const animation = Animated.loop(
      Animated.timing(progress, {
        duration: 1200,
        easing: Easing.inOut(Easing.cubic),
        toValue: 1,
        useNativeDriver: true,
      }),
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [progress]);

  return (
    <SafeAreaView
      className="flex-1"
      edges={['top', 'bottom']}
      style={styles.bootLoadingRoot}
    >
      <View style={styles.bootLoadingContent}>
        <Image
          resizeMode="contain"
          source={BOOTSPLASH_LOGO}
          style={styles.bootLoadingLogo}
        />
        <View style={styles.bootProgressTrack}>
          <Animated.View
            style={[
              styles.bootProgressIndicator,
              {
                transform: [
                  {
                    translateX: progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-96, 224],
                    }),
                  },
                ],
              },
            ]}
          />
        </View>
        <Text style={styles.bootLoadingText}>빼꼼이 기다리는 중...</Text>
      </View>
    </SafeAreaView>
  );
}

function OnboardingLoadingScreen() {
  const progress = useRef(new Animated.Value(0)).current;
  const mascotFloat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const progressAnimation = Animated.loop(
      Animated.timing(progress, {
        duration: 1100,
        easing: Easing.inOut(Easing.cubic),
        toValue: 1,
        useNativeDriver: true,
      }),
    );
    const mascotAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(mascotFloat, {
          duration: 760,
          easing: Easing.inOut(Easing.quad),
          toValue: 1,
          useNativeDriver: true,
        }),
        Animated.timing(mascotFloat, {
          duration: 760,
          easing: Easing.inOut(Easing.quad),
          toValue: 0,
          useNativeDriver: true,
        }),
      ]),
    );

    progressAnimation.start();
    mascotAnimation.start();

    return () => {
      progressAnimation.stop();
      mascotAnimation.stop();
    };
  }, [mascotFloat, progress]);

  return (
    <View style={styles.onboardingLoadingRoot}>
      <Animated.Image
        resizeMode="contain"
        source={ONBOARDING_LOADING_MASCOT}
        style={[
          styles.onboardingLoadingMascot,
          {
            transform: [
              {
                translateY: mascotFloat.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -10],
                }),
              },
              {
                rotate: mascotFloat.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['-2deg', '3deg'],
                }),
              },
            ],
          },
        ]}
      />
      <Text style={styles.onboardingLoadingTitle}>
        아이와 만날 준비를 하고 있어요
      </Text>
      <Text style={styles.onboardingLoadingDescription}>
        필요한 그림들을 미리 불러오는 중이에요.
      </Text>
      <View style={styles.onboardingProgressTrack}>
        <Animated.View
          style={[
            styles.onboardingProgressIndicator,
            {
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-92, 216],
                  }),
                },
              ],
            },
          ]}
        />
      </View>
    </View>
  );
}

function CurrentScreen({
  screen,
  navigate,
  goBack,
  canGoBackFromProfileSelect,
  onLogin,
  onConversationLoadingChange,
  onChatReportPress,
  onChatDetailPress,
  onChangeReportSelectedDate,
  onChangeReportVisibleMonth,
  onReportBack,
  onWeeklyReportPress,
  onObjectCaptureUploadPress,
  onObjectCaptureImageSelected,
  authNoticeMessage,
  reportSelectedDate,
  reportVisibleMonth,
  selectedChatSessionId,
  selectedWeeklyReportId,
  cameraBackScreen,
}: {
  screen: ScreenName;
  navigate: (screen: ScreenName) => void;
  onConversationLoadingChange: (isLoading: boolean) => void;
  goBack: () => void;
  canGoBackFromProfileSelect: boolean;
  onLogin: () => void;
  onChatReportPress: (chatSessionId: string) => void;
  onChatDetailPress: (chatSessionId: string) => void;
  onChangeReportSelectedDate: (date: string) => void;
  onChangeReportVisibleMonth: (visibleMonth: ReportVisibleMonth) => void;
  onReportBack: () => void;
  onWeeklyReportPress: (reportId: number) => void;
  onObjectCaptureUploadPress: () => void;
  onObjectCaptureImageSelected: (image: Asset) => Promise<void>;
  authNoticeMessage: string;
  reportSelectedDate: string;
  reportVisibleMonth: ReportVisibleMonth;
  selectedChatSessionId: string | null;
  selectedWeeklyReportId: number | null;
  cameraBackScreen: ScreenName;
}) {
  switch (screen) {
    case 'Login':
      return (
        <LoginScreen
          noticeMessage={authNoticeMessage}
          onLogin={onLogin}
          navigate={navigate}
        />
      );
    case 'ProfileSelect':
      return (
        <ProfileSelectScreen
          navigate={navigate}
          onBack={goBack}
          showBackButton={canGoBackFromProfileSelect}
        />
      );
    case 'ProfileOnboarding':
      return <ProfileOnboardingScreen navigate={navigate} />;
    case 'Collection':
      return (
        <CollectionScreen
          navigate={navigate}
          onConversationLoadingChange={onConversationLoadingChange}
        />
      );
    case 'Report':
      return (
        <ReportScreen
          selectedDate={reportSelectedDate}
          visibleMonth={reportVisibleMonth}
          onChangeSelectedDate={onChangeReportSelectedDate}
          onChangeVisibleMonth={onChangeReportVisibleMonth}
          onChatReportPress={onChatReportPress}
          onWeeklyReportPress={onWeeklyReportPress}
        />
      );
    case 'WeeklyReportDetail':
      return (
        <WeeklyReportDetailScreen
          reportId={selectedWeeklyReportId}
          onBack={onReportBack}
        />
      );
    case 'ChatReportDetail':
      return (
        <ChatReportDetailScreen
          chatSessionId={selectedChatSessionId}
          onBack={onReportBack}
          onChatDetailPress={onChatDetailPress}
        />
      );
    case 'ChatDetail':
      return (
        <ChatDetailScreen
          chatSessionId={selectedChatSessionId}
          onBack={() => navigate('ChatReportDetail')}
        />
      );
    case 'Profile':
      return <ProfileScreen navigate={navigate} />;
    case 'ProfileSettings':
      return <ProfileSettingsScreen navigate={navigate} />;
    case 'Settings':
      return <SettingsScreen navigate={navigate} />;
    case 'Conversation':
      return <ConversationScreen navigate={navigate} />;
    case 'ObjectInAppCamera':
      return (
        <ObjectInAppCameraScreen
          onBack={() => navigate(cameraBackScreen)}
          onCapture={onObjectCaptureImageSelected}
          onUploadPress={onObjectCaptureUploadPress}
        />
      );
    case 'ObjectPhotoConfirm':
      return <ObjectPhotoConfirmScreen navigate={navigate} onBack={goBack} />;
    case 'Home':
    default:
      return (
        <HomeScreen
          navigate={navigate}
          onConversationLoadingChange={onConversationLoadingChange}
        />
      );
  }
}

function getVisibleMonth(date: Date): ReportVisibleMonth {
  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
  };
}

function getBackgroundMusicTrack({
  activeScreen,
  authStatus,
  isConversationLoading,
  isStartupReady,
}: {
  activeScreen: ScreenName;
  authStatus: AuthStatus;
  isConversationLoading: boolean;
  isStartupReady: boolean;
}): BackgroundMusicTrack | null {
  if (
    !isStartupReady ||
    authStatus !== 'authenticated' ||
    activeScreen === 'Login'
  ) {
    return null;
  }

  if (isConversationLoading || activeScreen === 'Conversation') {
    return null;
  }

  return 'main';
}

const styles = StyleSheet.create({
  bootLoadingContent: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  bootLoadingLogo: {
    height: 120,
    width: 120,
  },
  bootLoadingRoot: {
    backgroundColor: BOOTSPLASH_BACKGROUND,
  },
  bootLoadingText: {
    color: 'rgba(0, 0, 0, 0.58)',
    fontFamily: 'Pretendard-Bold',
    fontSize: 14,
    lineHeight: 22,
    marginTop: 16,
    textAlign: 'center',
  },
  bootProgressIndicator: {
    backgroundColor: '#FFD21E',
    borderRadius: 999,
    height: '100%',
    width: 96,
  },
  bootProgressTrack: {
    backgroundColor: 'rgba(0, 0, 0, 0.08)',
    borderRadius: 999,
    height: 8,
    marginTop: 36,
    overflow: 'hidden',
    width: 224,
  },
  onboardingLoadingDescription: {
    color: 'rgba(0, 0, 0, 0.48)',
    fontFamily: 'Cafe24SsurroundAir',
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    textAlign: 'center',
  },
  onboardingLoadingMascot: {
    height: 156,
    width: 156,
  },
  onboardingLoadingRoot: {
    alignItems: 'center',
    backgroundColor: '#FEFBEC',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  onboardingLoadingTitle: {
    color: '#2F2416',
    fontFamily: 'Cafe24Ssurround',
    fontSize: 24,
    lineHeight: 32,
    marginTop: 22,
    textAlign: 'center',
  },
  onboardingProgressIndicator: {
    backgroundColor: '#FFD21E',
    borderRadius: 999,
    height: '100%',
    width: 92,
  },
  onboardingProgressTrack: {
    backgroundColor: 'rgba(0, 0, 0, 0.08)',
    borderRadius: 999,
    height: 8,
    marginTop: 28,
    overflow: 'hidden',
    width: 216,
  },
});

function toDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

export default App;

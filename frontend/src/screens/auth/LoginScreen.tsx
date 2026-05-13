import { useState, type ReactNode } from 'react';
import { ImageBackground, Pressable, Text, View } from 'react-native';
import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { login as kakaoLogin } from '@react-native-kakao/user';
import { socialLogin, type SocialLoginData } from '../../api/auth/socialLogin';
import { getNotificationSettings } from '../../api/profile/getNotificationSettings';
import { getProfiles } from '../../api/profile/getProfiles';
import { togglePushNotification } from '../../api/profile/togglePushNotification';
import { updatePin } from '../../api/profile/updatePin';
import { queryClient } from '../../app/queryClient';
import GoogleLogo from '../../assets/icons/auth/google.svg';
import KakaoLogo from '../../assets/icons/auth/kakao.svg';
import NewUserNotificationModal from '../../components/auth/NewUserNotificationModal';
import NewUserPinSetupModal from '../../components/auth/NewUserPinSetupModal';
import LoadingIndicator from '../../components/common/LoadingIndicator';
import { saveRefreshToken } from '../../services/authTokenStorage';
import { useAuthStore } from '../../store/useAuthStore';
import type { ScreenName } from '../../types/navigation';

type LoginScreenProps = {
  noticeMessage?: string;
  onLogin: () => void;
  navigate: (screen: ScreenName) => void;
};

type NewUserStep = 'none' | 'notification' | 'pin';

export default function LoginScreen({
  noticeMessage = '',
  onLogin,
}: LoginScreenProps) {
  const [isBackgroundLoaded, setIsBackgroundLoaded] = useState(false);
  const [isKakaoLoading, setIsKakaoLoading] = useState(false);
  const [kakaoLoginError, setKakaoLoginError] = useState('');
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [googleLoginError, setGoogleLoginError] = useState('');
  const [newUserStep, setNewUserStep] = useState<NewUserStep>('none');
  const [isPushEnabled, setIsPushEnabled] = useState(false);
  const [hasPushSettingLoaded, setHasPushSettingLoaded] = useState(false);
  const [isPushSaving, setIsPushSaving] = useState(false);
  const [pushErrorMessage, setPushErrorMessage] = useState('');
  const [isPinSaving, setIsPinSaving] = useState(false);
  const [pinErrorMessage, setPinErrorMessage] = useState('');
  const setAccessToken = useAuthStore((state) => state.setAccessToken);

  const prefetchData = (accessToken?: string) => {
    queryClient.removeQueries({ queryKey: ['profiles'] });
    return queryClient.fetchQuery({
      queryKey: ['profiles'],
      queryFn: () => getProfiles(accessToken),
    });
  };

  const finishLogin = async (accessToken?: string) => {
    await prefetchData(accessToken);
    onLogin();
  };

  const completeLogin = async (loginData: SocialLoginData) => {
    setAccessToken(loginData.accessToken);
    await saveRefreshToken(loginData.refreshToken);

    if (loginData.isNewUser) {
      setPushErrorMessage('');
      setHasPushSettingLoaded(false);
      setNewUserStep('notification');
      await loadPushSetting();
      return;
    }

    if (!loginData.hasPin) {
      setPinErrorMessage('');
      setNewUserStep('pin');
      return;
    }

    await finishLogin(loginData.accessToken);
  };

  const loadPushSetting = async () => {
    setIsPushSaving(true);

    try {
      const data = await getNotificationSettings();
      setIsPushEnabled(data.isPushEnabled);
      setHasPushSettingLoaded(true);
    } catch {
      setPushErrorMessage(
        '알림 설정을 불러오지 못했어요. 잠시 후 다시 시도해주세요.',
      );
    } finally {
      setIsPushSaving(false);
    }
  };

  const moveToPinSetup = () => {
    setPushErrorMessage('');
    setNewUserStep('pin');
  };

  const handleEnablePush = async () => {
    if (isPushSaving) {
      return;
    }

    setPushErrorMessage('');
    setIsPushSaving(true);

    try {
      let nextIsPushEnabled = isPushEnabled;

      if (!hasPushSettingLoaded) {
        const currentSettings = await getNotificationSettings();
        nextIsPushEnabled = currentSettings.isPushEnabled;
        setIsPushEnabled(nextIsPushEnabled);
        setHasPushSettingLoaded(true);
      }

      if (!nextIsPushEnabled) {
        const toggledSettings = await togglePushNotification();
        nextIsPushEnabled = toggledSettings.isPushEnabled;
        setIsPushEnabled(nextIsPushEnabled);
      }

      moveToPinSetup();
    } catch {
      setPushErrorMessage(
        '알림 설정을 저장하지 못했어요. 잠시 후 다시 시도해주세요.',
      );
    } finally {
      setIsPushSaving(false);
    }
  };

  const handleSubmitPin = async (pin: string) => {
    if (isPinSaving) {
      return;
    }

    setPinErrorMessage('');
    setIsPinSaving(true);

    try {
      await updatePin(pin);
      setNewUserStep('none');
      await finishLogin();
    } catch {
      setPinErrorMessage('PIN을 저장하지 못했어요. 잠시 후 다시 시도해주세요.');
    } finally {
      setIsPinSaving(false);
    }
  };

  const handleKakaoLogin = async () => {
    if (isKakaoLoading) {
      return;
    }

    setKakaoLoginError('');
    setIsKakaoLoading(true);

    try {
      const kakaoToken = await kakaoLogin();
      const kakaoAccessToken = kakaoToken.accessToken;

      if (!kakaoAccessToken) {
        throw new Error('Kakao access token was not returned.');
      }

      const loginData = await socialLogin({
        provider: 'KAKAO',
        providerToken: kakaoAccessToken,
      });

      await completeLogin(loginData);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isUserCancelled =
        message.toLowerCase().includes('cancel') ||
        message.includes('CANCELED') ||
        message.includes('CANCELLED');

      if (!isUserCancelled) {
        setKakaoLoginError(
          '카카오 로그인에 실패했어요. 잠시 후 다시 시도해주세요.',
        );
      }
    } finally {
      setIsKakaoLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isGoogleLoading) {
      return;
    }

    setGoogleLoginError('');
    setIsGoogleLoading(true);

    try {
      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });

      const signInResponse = await GoogleSignin.signIn();
      if (signInResponse.type === 'cancelled') {
        return;
      }

      const googleIdToken = signInResponse.data.idToken;
      if (!googleIdToken) {
        throw new Error('Google ID token was not returned.');
      }

      const loginData = await socialLogin({
        provider: 'GOOGLE',
        providerToken: googleIdToken,
      });

      await completeLogin(loginData);
    } catch (error) {
      if (isErrorWithCode(error)) {
        const googleErrorCode = error.code;

        if (googleErrorCode === statusCodes.SIGN_IN_CANCELLED) {
          return;
        }

        if (googleErrorCode === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          setGoogleLoginError(
            'Google Play 서비스를 사용할 수 없어요. 업데이트 후 다시 시도해주세요.',
          );
          return;
        }

        if (googleErrorCode === statusCodes.IN_PROGRESS) {
          return;
        }
      }

      setGoogleLoginError(
        '구글 로그인에 실패했어요. 잠시 후 다시 시도해주세요.',
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <ImageBackground
      source={require('../../assets/images/webp/auth/loginImage.webp')}
      className="flex-1 bg-background-base"
      onLoadEnd={() => setIsBackgroundLoaded(true)}
      onLoadStart={() => setIsBackgroundLoaded(false)}
      resizeMode="cover"
    >
      {!isBackgroundLoaded ? (
        <LoadingIndicator
          className="absolute inset-0 bg-background-base"
          label="로그인 화면을 불러오는 중이에요."
        />
      ) : null}
      <View className="flex-1 justify-end">
        <View className="w-full gap-4 p-8">
          {noticeMessage ? (
            <Text className="mb-1 text-center font-bold text-sm text-error">
              {noticeMessage}
            </Text>
          ) : null}

          <LoginButton
            backgroundClassName="bg-primary"
            disabled={isKakaoLoading}
            label={isKakaoLoading ? '카카오 로그인 중...' : '카카오로 시작하기'}
            logo={<KakaoLogo height={22} width={22} />}
            onPress={handleKakaoLogin}
            textClassName="text-black opacity-85"
          />

          {kakaoLoginError ? (
            <Text className="-mt-2 px-2 text-center font-bold text-sm text-error">
              {kakaoLoginError}
            </Text>
          ) : null}

          <LoginButton
            backgroundClassName="bg-white"
            disabled={isGoogleLoading}
            label={isGoogleLoading ? '구글 로그인 중...' : '구글로 시작하기'}
            logo={<GoogleLogo height={22} width={22} />}
            onPress={handleGoogleLogin}
            textClassName="text-black opacity-85"
          />

          {googleLoginError ? (
            <Text className="-mt-2 px-2 text-center font-bold text-sm text-error">
              {googleLoginError}
            </Text>
          ) : null}
        </View>
      </View>

      <NewUserNotificationModal
        errorMessage={pushErrorMessage}
        isSaving={isPushSaving}
        onEnableAndContinue={handleEnablePush}
        onSkip={moveToPinSetup}
        visible={newUserStep === 'notification'}
      />
      <NewUserPinSetupModal
        errorMessage={pinErrorMessage}
        isSaving={isPinSaving}
        onSubmit={handleSubmitPin}
        visible={newUserStep === 'pin'}
      />
    </ImageBackground>
  );
}

function LoginButton({
  backgroundClassName,
  disabled,
  label,
  logo,
  onPress,
  textClassName,
}: {
  backgroundClassName: string;
  disabled: boolean;
  label: string;
  logo: ReactNode;
  onPress: () => void;
  textClassName: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className={`h-20 overflow-hidden rounded-full border border-black/5 ${backgroundClassName} ${
        disabled ? 'opacity-70' : 'opacity-100'
      }`}
      disabled={disabled}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`h-full w-full flex-row items-center justify-center ${
            pressed ? 'scale-[0.98] opacity-80' : 'scale-100 opacity-100'
          }`}
        >
          <View className="absolute left-6">{logo}</View>
          <Text className={`font-cafe text-xl ${textClassName}`}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

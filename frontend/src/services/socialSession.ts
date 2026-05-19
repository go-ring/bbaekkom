import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { logout as kakaoLogout } from '@react-native-kakao/user';

export async function clearSocialProviderSessions() {
  await Promise.allSettled([clearGoogleSession(), clearKakaoSession()]);
}

async function clearGoogleSession() {
  await GoogleSignin.revokeAccess();
  await GoogleSignin.signOut();
}

async function clearKakaoSession() {
  await kakaoLogout();
}

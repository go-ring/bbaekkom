import { getUserInfo } from '../api/profile/getUserInfo';
import { useAuthStore } from '../store/useAuthStore';
import { clearAuthSession } from './authSession';
import { refreshAuthTokens } from './tokenRefreshService';

export type AuthBootstrapResult =
  | {
      status: 'authenticated';
      hasPin: boolean;
    }
  | {
      status: 'unauthenticated';
    };

export async function bootstrapAuthSession(): Promise<AuthBootstrapResult> {
  try {
    await refreshAuthTokens();
    const userInfo = await getUserInfo();

    return {
      status: 'authenticated',
      hasPin: userInfo.hasPin,
    };
  } catch {
    await clearAuthSession();
    return {
      status: 'unauthenticated',
    };
  }
}

export function markAuthSessionUnauthenticated() {
  useAuthStore.getState().clearAccessToken();
}

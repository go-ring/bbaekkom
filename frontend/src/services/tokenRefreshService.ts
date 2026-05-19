import {
  refreshAccessToken,
  type TokenRefreshData,
} from '../api/auth/refreshAccessToken';
import { useAuthStore } from '../store/useAuthStore';
import {
  getRefreshToken,
  saveRefreshToken,
} from './authTokenStorage';
import { clearAuthSession } from './authSession';

let tokenRefreshRequest: Promise<TokenRefreshData> | null = null;

export function refreshAuthTokens() {
  if (!tokenRefreshRequest) {
    tokenRefreshRequest = requestAuthTokenRefresh().finally(() => {
      tokenRefreshRequest = null;
    });
  }

  return tokenRefreshRequest;
}

async function requestAuthTokenRefresh() {
  try {
    const refreshToken = await getRefreshToken();

    if (!refreshToken) {
      throw new Error('Refresh token is missing.');
    }

    const refreshed = await refreshAccessToken({ refreshToken });

    useAuthStore.getState().setAccessToken(refreshed.accessToken);
    await saveRefreshToken(refreshed.refreshToken);

    return refreshed;
  } catch (error) {
    await clearAuthSession({ unauthenticatedReason: 'expired' });
    throw error;
  }
}

import { queryClient } from '../app/queryClient';
import {
  useAuthStore,
  type AuthUnauthenticatedReason,
} from '../store/useAuthStore';
import { useSelectedProfileStore } from '../store/useSelectedProfileStore';
import { clearRefreshToken } from './authTokenStorage';
import { clearSocialProviderSessions } from './socialSession';

type ClearAuthSessionOptions = {
  clearSocialSession?: boolean;
  unauthenticatedReason?: AuthUnauthenticatedReason;
};

export async function clearAuthSession({
  clearSocialSession = false,
  unauthenticatedReason = 'manual',
}: ClearAuthSessionOptions = {}) {
  useAuthStore.getState().clearAccessToken(unauthenticatedReason);
  useSelectedProfileStore.getState().clearSelectedProfileId();
  queryClient.clear();
  await clearRefreshToken();

  if (clearSocialSession) {
    await clearSocialProviderSessions();
  }
}

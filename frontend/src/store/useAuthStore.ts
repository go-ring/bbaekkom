import { create } from 'zustand';

export type AuthStatus = 'checking' | 'authenticated' | 'unauthenticated';
export type AuthUnauthenticatedReason = 'expired' | 'manual' | null;

type AuthState = {
  accessToken: string | null;
  authStatus: AuthStatus;
  unauthenticatedReason: AuthUnauthenticatedReason;
  setAccessToken: (accessToken: string) => void;
  clearAccessToken: (reason?: AuthUnauthenticatedReason) => void;
};

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  authStatus: 'checking',
  unauthenticatedReason: null,
  setAccessToken: (accessToken) =>
    set({
      accessToken,
      authStatus: 'authenticated',
      unauthenticatedReason: null,
    }),
  clearAccessToken: (reason = 'manual') =>
    set({
      accessToken: null,
      authStatus: 'unauthenticated',
      unauthenticatedReason: reason,
    }),
}));

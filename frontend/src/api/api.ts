import { API_BASE_URL } from '@env';
import axios, { AxiosHeaders } from 'axios';
import { refreshAuthTokens } from '../services/tokenRefreshService';
import { useAuthStore } from '../store/useAuthStore';

declare module 'axios' {
  export interface AxiosRequestConfig {
    accessToken?: string;
    skipAuthRefresh?: boolean;
    _retry?: boolean;
  }
}

export const BASE_URL = API_BASE_URL;

export interface ApiResponse<T> {
  status: number;
  message: string;
  data: T;
}

export const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const accessToken = config.accessToken || useAuthStore.getState().accessToken;

  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (!axios.isAxiosError(error) || !error.config) {
      return Promise.reject(error);
    }

    const originalRequest = error.config;
    const isUnauthorized = error.response?.status === 401;
    const isAuthRequest =
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/token/refresh');

    if (
      !isUnauthorized ||
      originalRequest.skipAuthRefresh ||
      originalRequest._retry ||
      isAuthRequest
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      const refreshed = await refreshAuthTokens();

      originalRequest.headers = AxiosHeaders.from(originalRequest.headers);
      originalRequest.headers.set(
        'Authorization',
        `${refreshed.tokenType} ${refreshed.accessToken}`,
      );

      return api(originalRequest);
    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  },
);

import { type ApiResponse } from '../api';
import { tokenRefreshClient } from './tokenRefreshClient';

export interface RefreshAccessTokenRequest {
  refreshToken: string;
}

export interface TokenRefreshData {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer' | string;
}

export async function refreshAccessToken(
  request: RefreshAccessTokenRequest,
): Promise<TokenRefreshData> {
  const response = await tokenRefreshClient.post<ApiResponse<TokenRefreshData>>(
    '/auth/token/refresh',
    request,
  );
  return response.data.data;
}

import { api, type ApiResponse } from '../api';
import type { SmartThingsAuthorizationUrl } from '../../types/smartthings';

export async function getSmartThingsAuthorizationUrl(): Promise<SmartThingsAuthorizationUrl> {
  const response = await api.get<ApiResponse<SmartThingsAuthorizationUrl>>(
    '/smartthings/authorization-url',
  );

  return response.data.data;
}

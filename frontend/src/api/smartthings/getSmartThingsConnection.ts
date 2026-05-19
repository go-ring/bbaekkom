import { api, type ApiResponse } from '../api';
import type { SmartThingsConnection } from '../../types/smartthings';

export async function getSmartThingsConnection(): Promise<SmartThingsConnection> {
  const response = await api.get<ApiResponse<SmartThingsConnection>>(
    '/smartthings/connection',
  );

  return response.data.data;
}

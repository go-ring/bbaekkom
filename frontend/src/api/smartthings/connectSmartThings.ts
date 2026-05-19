import { api, type ApiResponse } from '../api';
import type { SmartThingsConnection } from '../../types/smartthings';

export async function connectSmartThings(code: string): Promise<SmartThingsConnection> {
  const response = await api.post<ApiResponse<SmartThingsConnection>>(
    '/smartthings/connection',
    { code },
  );

  return response.data.data;
}

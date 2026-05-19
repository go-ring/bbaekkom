import { api, type ApiResponse } from '../api';
import type { SmartThingsDevice } from '../../types/smartthings';

export async function syncSmartThingsDevices(): Promise<SmartThingsDevice[]> {
  const response = await api.post<ApiResponse<SmartThingsDevice[]>>(
    '/smartthings/devices/sync',
  );

  return response.data.data;
}

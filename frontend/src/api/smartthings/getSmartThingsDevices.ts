import { api, type ApiResponse } from '../api';
import type { SmartThingsDevice } from '../../types/smartthings';

export async function getSmartThingsDevices(): Promise<SmartThingsDevice[]> {
  const response = await api.get<ApiResponse<SmartThingsDevice[]>>(
    '/smartthings/devices',
  );

  return response.data.data;
}

import { api, type ApiResponse } from '../api';
import type { SmartThingsDevice } from '../../types/smartthings';

export async function setDefaultSmartThingsLight(
  deviceId: number,
): Promise<SmartThingsDevice> {
  const response = await api.post<ApiResponse<SmartThingsDevice>>(
    `/smartthings/devices/${deviceId}/default-light`,
  );

  return response.data.data;
}

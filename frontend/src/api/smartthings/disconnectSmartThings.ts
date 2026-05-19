import { api, type ApiResponse } from '../api';

export async function disconnectSmartThings(): Promise<void> {
  await api.delete<ApiResponse<null>>('/smartthings/connection');
}

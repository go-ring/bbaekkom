import { api, type ApiResponse } from '../api';

/**
 * 개발용 조명 강제 옵션을 토글합니다.
 * 마스코트 캐릭터를 5번 클릭하면 호출됩니다.
 */
export async function toggleDevLightOption(): Promise<boolean> {
  const response = await api.post<ApiResponse<boolean>>(
    '/smartthings/settings/dev-light-option/toggle',
  );
  return response.data.data;
}

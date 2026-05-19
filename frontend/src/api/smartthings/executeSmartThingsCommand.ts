import { api, type ApiResponse } from '../api';
import type { SmartThingsCommandExecuteRequest } from '../../types/smartthings';

export async function executeSmartThingsCommand({
  accessToken,
  request,
}: {
  accessToken?: string | null;
  request: SmartThingsCommandExecuteRequest;
}): Promise<void> {
  await api.post<ApiResponse<unknown>>('/smartthings/commands/execute', request, {
    accessToken: accessToken ?? undefined,
  });
}

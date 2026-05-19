import { api, type ApiResponse } from '../api';
import type {
  DeleteHiddenPromptParams,
  DeleteHiddenPromptResult,
} from '../../types/character';

export async function deleteHiddenPrompt({
  characterId,
  promptId,
}: DeleteHiddenPromptParams): Promise<DeleteHiddenPromptResult> {
  const response = await api.delete<ApiResponse<DeleteHiddenPromptResult>>(
    `/characters/${characterId}/prompts/${promptId}`,
  );

  return response.data.data;
}
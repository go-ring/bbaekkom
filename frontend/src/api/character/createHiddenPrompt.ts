import { api, type ApiResponse } from '../api';
import type {
  CreateHiddenPromptParams,
  HiddenPrompt,
} from '../../types/character';

export async function createHiddenPrompt({
  characterId,
  payload,
}: CreateHiddenPromptParams): Promise<HiddenPrompt> {
  const response = await api.post<ApiResponse<HiddenPrompt>>(
    `/characters/${characterId}/prompts`,
    payload,
  );

  return response.data.data;
}
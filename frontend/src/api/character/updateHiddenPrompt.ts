import { api, type ApiResponse } from '../api';
import type {
  HiddenPrompt,
  UpdateHiddenPromptParams,
} from '../../types/character';

export async function updateHiddenPrompt({
  characterId,
  payload,
  promptId,
}: UpdateHiddenPromptParams): Promise<HiddenPrompt> {
  const response = await api.put<ApiResponse<HiddenPrompt>>(
    `/characters/${characterId}/prompts/${promptId}`,
    payload,
  );

  return response.data.data;
}
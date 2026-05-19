import { api, type ApiResponse } from '../api';
import type {
  GetHiddenPromptsParams,
  HiddenPromptList,
} from '../../types/character';

export async function getHiddenPrompts({
  characterId,
}: GetHiddenPromptsParams): Promise<HiddenPromptList> {
  const response = await api.get<ApiResponse<HiddenPromptList>>(
    `/characters/${characterId}/prompts`,
  );

  return response.data.data;
}
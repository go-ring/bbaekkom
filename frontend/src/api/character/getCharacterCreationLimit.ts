import { api, type ApiResponse } from '../api';
import type { CharacterCreationLimit } from '../../types/character';

export async function getCharacterCreationLimit({
  profileId,
}: {
  profileId: number;
}): Promise<CharacterCreationLimit> {
  const response = await api.get<ApiResponse<CharacterCreationLimit>>(
    `/profiles/${profileId}/characters/creation-limit`,
  );

  return response.data.data;
}

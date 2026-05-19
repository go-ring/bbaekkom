import { api, type ApiResponse } from '../api';
import type {
  CreateCharacterRequest,
  CreateCharacterResult,
} from '../../types/character';

export async function createCharacter({
  candidateId,
  profileId,
}: {
  candidateId: string;
  profileId: number;
}): Promise<CreateCharacterResult> {
  const response = await api.post<ApiResponse<CreateCharacterResult>>(
    `/profiles/${profileId}/characters`,
    { candidateId } satisfies CreateCharacterRequest,
  );

  return response.data.data;
}

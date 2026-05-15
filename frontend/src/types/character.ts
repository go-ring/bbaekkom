export type CharacterSummary = {
  characterId: number;
  characterName: string | null;
  characterImageUrl: string | null;
  objectName?: string | null;
  thumbnailImageUrl?: string | null;
};

export type CharacterFacePartPosition = {
  centerX: number;
  centerY: number;
  width: number;
  height: number;
  rotation: number;
};

export type CharacterFacePosition = {
  coordinateType: 'NORMALIZED' | string;
  parts: {
    leftEye: CharacterFacePartPosition;
    rightEye: CharacterFacePartPosition;
    nose: CharacterFacePartPosition;
    mouth: CharacterFacePartPosition;
  };
};

export type CharacterFacePartMetadata = {
  file: string;
  role: string;
  naturalSize: {
    width: number;
    height: number;
  };
  anchor: {
    x: number;
    y: number;
    type: string;
  };
  core: {
    x: number;
    y: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
  };
  rotation: number;
};

export type CharacterFacePartKey = 'leftEye' | 'rightEye' | 'nose' | 'mouth';

export type CharacterFacePartMetadataMap = Record<
  CharacterFacePartKey,
  CharacterFacePartMetadata
>;

export type CharacterFaceAssets = {
  emotion: string;
  leftEyeImageUrl: string;
  rightEyeImageUrl: string;
  noseImageUrl: string;
  mouthImageUrl: string;
  partMetadata: CharacterFacePartMetadataMap;
};

export type CharacterBaseImage = {
  imageUrl: string;
};

export type CharacterPersonality = {
  personalityId: number;
  personalityName: string;
  personalityDisplayName?: string;
};

export type CharacterDetail = CharacterSummary & {
  personalityId?: number;
  personality?: CharacterPersonality;
  objectName: string | null;
  speakingStyle?: string;
  voiceType?: string;
  baseImageUrl?: string;
  baseImage?: CharacterBaseImage;
  thumbnailImageUrl?: string | null;
  defaultEmotion?: string;
  faceAssets?: CharacterFaceAssets | CharacterFaceAssets[];
  facePosition?: CharacterFacePosition;
  lastChatAt?: string | null;
  lastTimerMinutes?: number | null;
  createdAt: string;
  updatedAt?: string;
};

export type CharacterPage = {
  content: CharacterSummary[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
};

export type GetCharactersParams = {
  profileId: number;
  page?: number;
  size?: number;
};

export type GetCharacterDetailParams = {
  profileId: number;
  characterId: number;
};

export type DeleteCharacterParams = GetCharacterDetailParams;

export type DeleteCharacterResult = null;

export type CharacterCreationLimit = {
  dailyLimit: number;
  usedCount: number;
  remainingCount: number;
  canCreate: boolean;
  resetAt: string;
};

export type ObjectCandidateBoundingBox = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type ObjectCandidate = {
  candidateId: string;
  objectName: string;
  confidence: number;
  previewImageUrl: string;
  imageWidth: number;
  imageHeight: number;
  originalImageWidth: number;
  originalImageHeight: number;
  boundingBox: ObjectCandidateBoundingBox;
  originalBoundingBox: ObjectCandidateBoundingBox;
  expiresInSeconds: number;
};

export type ObjectCandidateCheckResult = {
  profileId: number;
  candidate: ObjectCandidate | null;
};

export type ObjectCandidateRequestImage = {
  uri: string;
  fileName?: string | null;
  type?: string | null;
};

export type CreateCharacterRequest = {
  candidateId: string;
};

export type UpdateCharacterNameRequest = {
  characterName: string;
};

export type UpdateCharacterNameResult = {
  characterId: number;
  characterName: string;
};

export type CreateCharacterResult = {
  profileId: number;
  characterId: number;
  characterName: string | null;
  objectName: string | null;
  personality: CharacterPersonality;
  speakingStyle: string;
  voiceType: string;
  baseImage: CharacterBaseImage;
  thumbnailImageUrl: string;
  defaultEmotion: string;
  faceAssets: CharacterFaceAssets;
  facePosition: CharacterFacePosition;
  createdAt: string;
  characterImageUrl?: string | null;
};

export type HiddenPrompt = {
  hiddenPromptId: number;
  prompt: string;
  createdAt: string;
  updatedAt: string;
};

export type HiddenPromptList = {
  prompts: HiddenPrompt[];
};

export type HiddenPromptPayload = {
  prompt: string;
};

export type GetHiddenPromptsParams = {
  characterId: number;
};

export type CreateHiddenPromptParams = GetHiddenPromptsParams & {
  payload: HiddenPromptPayload;
};

export type UpdateHiddenPromptParams = CreateHiddenPromptParams & {
  promptId: number;
};

export type DeleteHiddenPromptParams = GetHiddenPromptsParams & {
  promptId: number;
};

export type DeleteHiddenPromptResult = null;

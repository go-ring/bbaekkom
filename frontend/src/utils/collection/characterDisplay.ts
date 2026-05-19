import type { CharacterDetail, CharacterSummary } from '../../types/character';

export function findSelectedCharacter(
  selectedCharacterId: number | null,
  characters: CharacterSummary[],
) {
  if (!selectedCharacterId) {
    return undefined;
  }

  return characters.find(
    (character) => character.characterId === selectedCharacterId,
  );
}

export function isCharacterDetail(
  character?: CharacterDetail | CharacterSummary,
): character is CharacterDetail {
  return Boolean(
    character &&
    ('personalityId' in character ||
      'personality' in character ||
      'speakingStyle' in character ||
      'createdAt' in character ||
      'faceAssets' in character),
  );
}

export function getCharacterDescription(
  character: CharacterDetail | CharacterSummary,
) {
  if (isCharacterDetail(character) && character.objectName) {
    return `${character.objectName}에서 태어난 ${getCharacterDisplayName(character)}이에요.`;
  }

  return '아이와 대화하며 조금씩 친해지는 캐릭터예요.';
}

export function getCharacterSettingsDescription(
  character: CharacterDetail | CharacterSummary,
) {
  const name = getCharacterDisplayName(character);

  return `${name}${getParticle(name, '이', '가')} 아이와 대화하면서 알려줄 내용이나 지켜야 할 내용을 정해주세요.`;
}

export function getCharacterMinutes(
  character: CharacterSummary | CharacterDetail,
) {
  if (isCharacterDetail(character)) {
    return character.lastTimerMinutes;
  }

  return null;
}

export function getCharacterDisplayImageUrl(
  character: CharacterSummary | CharacterDetail,
) {
  return character.thumbnailImageUrl ?? null;
}

export function getCharacterDisplayName(
  character: CharacterSummary | CharacterDetail,
) {
  return getDisplayText(
    character.characterName,
    character.objectName ?? '친구',
  );
}

export function getCharacterDetailDisplayName(
  character: CharacterSummary | CharacterDetail,
) {
  if (!hasCharacterName(character)) {
    return '이름을 지어주세요';
  }

  return getCharacterDisplayName(character);
}

export function hasCharacterName(
  character: CharacterSummary | CharacterDetail,
) {
  return Boolean(character.characterName?.trim());
}

export function formatDateLabel(date: string | null | undefined) {
  if (!date) {
    return '준비 중';
  }

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return '준비 중';
  }

  return `${parsedDate.getMonth() + 1}월 ${parsedDate.getDate()}일`;
}

export function getPastelCardClassName(index: number) {
  return PASTEL_CARD_CLASS_NAMES[index % PASTEL_CARD_CLASS_NAMES.length];
}

export function getParticle(
  text: string | null | undefined,
  withBatchim: string,
  withoutBatchim: string,
) {
  if (!text) {
    return withoutBatchim;
  }

  const lastCharCode = text.charCodeAt(text.length - 1);
  const hangulBaseCode = 0xac00;
  const hangulEndCode = 0xd7a3;

  if (lastCharCode < hangulBaseCode || lastCharCode > hangulEndCode) {
    return withoutBatchim;
  }

  return (lastCharCode - hangulBaseCode) % 28 === 0
    ? withoutBatchim
    : withBatchim;
}

function getDisplayText(text: string | null | undefined, fallback: string) {
  return text?.trim() || fallback;
}

export const PASTEL_CARD_CLASS_NAMES = ['bg-background-yellow/40'];

export const HERO_MESSAGE_TEMPLATES = [
  (name: string | null) => {
    const displayName = getDisplayText(name, '친구');
    return `${displayName}${getParticle(displayName, '이', '가')} 심심해해요`;
  },
  (name: string | null) => {
    const displayName = getDisplayText(name, '친구');
    return `${displayName}${getParticle(displayName, '이', '가')} 기다리고 있어요`;
  },
  (name: string | null) => {
    const displayName = getDisplayText(name, '친구');
    return `${displayName}${getParticle(displayName, '이', '가')} 같이 놀고 싶대요`;
  },
  (name: string | null) => {
    const displayName = getDisplayText(name, '친구');
    return `${displayName}${getParticle(displayName, '이', '가')} 이야기를 들려달래요`;
  },
];

const EMOTION_NAME_BY_CODE = {
  HAPPINESS: '행복함',
  PRIDE: '자랑스러움',
  EXCITEMENT: '신남',
  CALMNESS: '평온함',
  SATISFACTION: '만족스러움',
  GRATITUDE: '감사함',
  ANGER: '화남',
  ANXIETY: '불안함',
  FEAR: '무서움',
  SADNESS: '슬픔',
  TIREDNESS: '피곤함',
  DISAPPOINTMENT: '실망스러움',
  CURIOSITY: '호기심',
  CONFUSION: '당황함',
  BOREDOM: '지루함',
} as const;

export type EmotionCode = keyof typeof EMOTION_NAME_BY_CODE;

export function formatEmotionName(emotionName: string) {
  const normalizedEmotionName = emotionName.trim().toUpperCase();

  if (isEmotionCode(normalizedEmotionName)) {
    return EMOTION_NAME_BY_CODE[normalizedEmotionName];
  }

  return emotionName;
}

function isEmotionCode(emotionName: string): emotionName is EmotionCode {
  return emotionName in EMOTION_NAME_BY_CODE;
}

import { useEffect, useRef, useState } from 'react';

const SPEECH_BUBBLE_MESSAGES = [
  '나랑 얘기하자',
  '나랑 놀자',
  '오늘은 무슨 일이 있었어?',
  '오늘도 반가워!',
  '같이 이야기할래?',
  '내가 기다리고 있었어!',
];

export function usePlazaSpeechBubbleCycle(characterIds: number[]) {
  const [activeBubble, setActiveBubble] = useState<{
    characterId: number;
    message: string;
  } | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isMounted = true;

    const clearBubble = () => {
      setActiveBubble(null);
    };

    const scheduleNextBubble = (delay: number) => {
      timeoutRef.current = setTimeout(() => {
        if (!isMounted || characterIds.length === 0) {
          return;
        }

        const characterId =
          characterIds[Math.floor(Math.random() * characterIds.length)];
        const message =
          SPEECH_BUBBLE_MESSAGES[
            Math.floor(Math.random() * SPEECH_BUBBLE_MESSAGES.length)
          ];

        setActiveBubble({ characterId, message });

        timeoutRef.current = setTimeout(() => {
          if (!isMounted) {
            return;
          }

          clearBubble();
          scheduleNextBubble(randomBetween(4500, 9500));
        }, randomBetween(1900, 3000));
      }, delay);
    };

    scheduleNextBubble(randomBetween(2500, 5200));

    return () => {
      isMounted = false;

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [characterIds]);

  return activeBubble;
}

function randomBetween(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

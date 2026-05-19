import { useEffect, useRef, useState } from 'react';

export type PlazaSpecialAction =
  | 'happyJump'
  | 'laughRoll'
  | 'surprise'
  | 'wave'
  | 'wiggle';

const SPECIAL_ACTIONS: PlazaSpecialAction[] = [
  'wave',
  'happyJump',
  'laughRoll',
  'wiggle',
  'surprise',
];

export function usePlazaSpecialActionCycle(seed: number, enabled = true) {
  const [action, setAction] = useState<PlazaSpecialAction>('wave');
  const [triggerKey, setTriggerKey] = useState(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let isMounted = true;

    const scheduleNext = (delay: number) => {
      timeoutRef.current = setTimeout(() => {
        if (!isMounted) {
          return;
        }

        if (!enabled) {
          scheduleNext(randomBetween(16000, 34000));
          return;
        }

        if (Math.random() < 0.36) {
          setAction(getRandomAction());
          setTriggerKey((current) => current + 1);
        }

        scheduleNext(randomBetween(16000, 34000));
      }, delay);
    };

    scheduleNext(7000 + (seed % 5) * 1200 + randomBetween(0, 5500));

    return () => {
      isMounted = false;

      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [enabled, seed]);

  return { action, triggerKey };
}

function getRandomAction() {
  return SPECIAL_ACTIONS[Math.floor(Math.random() * SPECIAL_ACTIONS.length)];
}

function randomBetween(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

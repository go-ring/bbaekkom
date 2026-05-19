import {
  type MutableRefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

const IDLE_MIN_DELAY_MS = 650;
const IDLE_MAX_DELAY_MS = 1400;
const CALM_IDLE_MIN_DELAY_MS = 1800;
const CALM_IDLE_MAX_DELAY_MS = 4200;
const GATHER_CHARACTER_MIN_DELAY_MS = 100;
const GATHER_CHARACTER_MAX_DELAY_MS = 500;
const GATHER_TARGET_RADIUS_X = 82;
const GATHER_TARGET_RADIUS_Y = 54;
const GATHER_SETTLE_MS = 3200;
const CROWD_PRESSURE_THRESHOLD = 0.2;

export type PlazaCrowdLayout = {
  bounds: {
    maxX: number;
    maxY: number;
    minX: number;
    minY: number;
  };
  centerX: number;
  centerY: number;
};

export type PlazaMotionTarget = {
  commandId: number;
  delayMs: number;
  durationScale: number;
  hopCount: number;
  showReaction: boolean;
  snap?: boolean;
  x: number;
  y: number;
};

type PlazaPoint = {
  x: number;
  y: number;
};

type PlazaCharacterState = {
  characterId: number;
  layout: PlazaCrowdLayout;
  position: PlazaPoint;
};

export function usePlazaCrowdController({
  characterIds,
  layouts,
}: {
  characterIds: number[];
  layouts: PlazaCrowdLayout[];
}) {
  const [motionTargets, setMotionTargets] = useState<
    Record<number, PlazaMotionTarget>
  >({});
  const [characterPositions, setCharacterPositions] = useState<
    Record<number, PlazaPoint>
  >({});
  const commandIdRef = useRef(0);
  const positionsRef = useRef<Record<number, PlazaPoint>>({});
  const pauseIdleUntilRef = useRef(0);

  useEffect(() => {
    const nextPositions: Record<number, PlazaPoint> = {};

    characterIds.forEach((characterId, index) => {
      const layout = layouts[index];

      if (!layout) {
        return;
      }

      nextPositions[characterId] = positionsRef.current[characterId] ?? {
        x: layout.centerX,
        y: layout.centerY,
      };
    });

    positionsRef.current = nextPositions;
    setCharacterPositions(nextPositions);
    setMotionTargets((currentTargets) =>
      characterIds.reduce<Record<number, PlazaMotionTarget>>(
        (nextTargets, characterId) => {
          if (currentTargets[characterId]) {
            nextTargets[characterId] = currentTargets[characterId];
          }

          return nextTargets;
        },
        {},
      ),
    );
  }, [characterIds, layouts]);

  const handlePlazaPress = useCallback(
    (x: number, y: number) => {
      const shuffledCharacterIds = shuffle(characterIds);
      let nextDelayMs = 0;
      const nextTargets: Record<number, PlazaMotionTarget> = {};
      const nextPositions = { ...positionsRef.current };

      shuffledCharacterIds.forEach((characterId, index) => {
        const layout = layouts[characterIds.indexOf(characterId)];

        if (!layout) {
          return;
        }

        const delayMs =
          index === 0
            ? 0
            : nextDelayMs +
              randomInt(
                GATHER_CHARACTER_MIN_DELAY_MS,
                GATHER_CHARACTER_MAX_DELAY_MS,
              );
        const targetPoint = clampToLayoutBounds(
          getRandomGatherPoint(x, y),
          layout,
        );

        nextDelayMs = delayMs;
        nextPositions[characterId] = targetPoint;
        nextTargets[characterId] = {
          commandId: nextCommandId(commandIdRef),
          delayMs,
          durationScale: 1.9,
          hopCount: 4,
          showReaction: true,
          x: targetPoint.x,
          y: targetPoint.y,
        };
      });

      positionsRef.current = nextPositions;
      pauseIdleUntilRef.current = Date.now() + nextDelayMs + GATHER_SETTLE_MS;
      setCharacterPositions(nextPositions);
      setMotionTargets((currentTargets) => ({
        ...currentTargets,
        ...nextTargets,
      }));
    },
    [characterIds, layouts],
  );

  const handleCharacterDrop = useCallback(
    (characterId: number, point: PlazaPoint) => {
      const characterIndex = characterIds.indexOf(characterId);
      const layout = layouts[characterIndex];

      if (!layout) {
        return;
      }

      const targetPoint = clampToLayoutBounds(point, layout);
      const nextPositions = {
        ...positionsRef.current,
        [characterId]: targetPoint,
      };

      positionsRef.current = nextPositions;
      pauseIdleUntilRef.current = Date.now() + 900;
      setCharacterPositions(nextPositions);
      setMotionTargets((currentTargets) => ({
        ...currentTargets,
        [characterId]: {
          commandId: nextCommandId(commandIdRef),
          delayMs: 0,
          durationScale: 0.55,
          hopCount: 1,
          showReaction: false,
          snap: true,
          x: targetPoint.x,
          y: targetPoint.y,
        },
      }));
    },
    [characterIds, layouts],
  );

  useEffect(() => {
    let isMounted = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const scheduleNext = (delayMs: number) => {
      timeoutId = setTimeout(() => {
        if (!isMounted || characterIds.length === 0) {
          return;
        }

        if (Date.now() < pauseIdleUntilRef.current) {
          scheduleNext(IDLE_MAX_DELAY_MS);
          return;
        }

        const characterStates = getCharacterStates(
          characterIds,
          layouts,
          positionsRef.current,
        );
        const movingCharacterIds = chooseCharactersToMove(characterStates);
        const nextTargets: Record<number, PlazaMotionTarget> = {};
        const nextPositions = { ...positionsRef.current };

        movingCharacterIds.forEach((characterId) => {
          const state = characterStates.find(
            (characterState) => characterState.characterId === characterId,
          );

          if (!state) {
            return;
          }

          const otherPositions = characterStates
            .filter(
              (characterState) =>
                characterState.characterId !== state.characterId,
            )
            .map((characterState) => characterState.position);
          const targetPoint = getNextCrowdTarget(
            state.position,
            state.layout,
            otherPositions,
          );

          nextPositions[characterId] = targetPoint;
          nextTargets[characterId] = {
            commandId: nextCommandId(commandIdRef),
            delayMs: 0,
            durationScale: 1,
            hopCount: randomInt(1, 3),
            showReaction: false,
            x: targetPoint.x,
            y: targetPoint.y,
          };
        });

        if (Object.keys(nextTargets).length > 0) {
          positionsRef.current = nextPositions;
          setCharacterPositions(nextPositions);
          setMotionTargets((currentTargets) => ({
            ...currentTargets,
            ...nextTargets,
          }));
          scheduleNext(randomBetween(IDLE_MIN_DELAY_MS, IDLE_MAX_DELAY_MS));
          return;
        }

        scheduleNext(
          randomBetween(CALM_IDLE_MIN_DELAY_MS, CALM_IDLE_MAX_DELAY_MS),
        );
      }, delayMs);
    };

    scheduleNext(randomBetween(700, 1900));

    return () => {
      isMounted = false;

      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [characterIds, layouts]);

  return {
    characterPositions,
    handleCharacterDrop,
    handlePlazaPress,
    motionTargets,
  };
}

function getCharacterStates(
  characterIds: number[],
  layouts: PlazaCrowdLayout[],
  positions: Record<number, PlazaPoint>,
) {
  return characterIds.reduce<PlazaCharacterState[]>(
    (states, characterId, index) => {
      const layout = layouts[index];

      if (!layout) {
        return states;
      }

      states.push({
        characterId,
        layout,
        position: positions[characterId] ?? {
          x: layout.centerX,
          y: layout.centerY,
        },
      });

      return states;
    },
    [],
  );
}

function chooseCharactersToMove(characterStates: PlazaCharacterState[]) {
  const pressuredCharacters = characterStates
    .map((characterState) => ({
      characterId: characterState.characterId,
      pressure:
        getCrowdPressure(
          characterState.position,
          characterStates
            .filter(
              (otherState) =>
                otherState.characterId !== characterState.characterId,
            )
            .map((otherState) => otherState.position),
        ) +
        getEdgePressure(characterState.position, characterState.layout) * 5,
    }))
    .filter(
      (characterState) => characterState.pressure > CROWD_PRESSURE_THRESHOLD,
    )
    .sort((left, right) => right.pressure - left.pressure);

  if (pressuredCharacters.length > 0) {
    return pressuredCharacters
      .slice(0, Math.min(2, pressuredCharacters.length))
      .map((characterState) => characterState.characterId);
  }

  if (Math.random() < 0.18) {
    return [];
  }

  const randomCharacter =
    characterStates[Math.floor(Math.random() * characterStates.length)];

  return randomCharacter ? [randomCharacter.characterId] : [];
}

function getNextCrowdTarget(
  current: PlazaPoint,
  layout: PlazaCrowdLayout,
  otherPositions: PlazaPoint[],
) {
  const bounds = getAbsoluteBounds(layout);
  const maxXStep = Math.max(10, (bounds.maxX - bounds.minX) * 0.18);
  const maxYStep = Math.max(8, (bounds.maxY - bounds.minY) * 0.16);
  const crowdPressure = getCrowdPressure(current, otherPositions);
  const edgePressure = getEdgePressure(current, layout);
  const needsCorrection =
    crowdPressure > CROWD_PRESSURE_THRESHOLD || edgePressure > 0;
  const candidateCount = needsCorrection ? 18 : 12;
  const xStep = needsCorrection ? maxXStep : maxXStep * 1.28;
  const yStep = needsCorrection ? maxYStep : maxYStep * 1.18;
  const candidates = Array.from({ length: candidateCount }, () =>
    clampToLayoutBounds(
      {
        x: getBoundedStep(current.x, bounds.minX, bounds.maxX, xStep),
        y: getBoundedStep(current.y, bounds.minY, bounds.maxY, yStep),
      },
      layout,
    ),
  );

  return candidates.reduce((bestCandidate, candidate) => {
    if (
      getCandidateScore(
        candidate,
        current,
        layout,
        otherPositions,
        needsCorrection,
      ) >
      getCandidateScore(
        bestCandidate,
        current,
        layout,
        otherPositions,
        needsCorrection,
      )
    ) {
      return candidate;
    }

    return bestCandidate;
  }, candidates[0]);
}

function getCandidateScore(
  candidate: PlazaPoint,
  current: PlazaPoint,
  layout: PlazaCrowdLayout,
  otherPositions: PlazaPoint[],
  needsCorrection: boolean,
) {
  const center = getLayoutCenter(layout);
  const bounds = getAbsoluteBounds(layout);
  const normalizedCenterDistance =
    Math.abs(candidate.x - center.x) / Math.max(1, bounds.maxX - bounds.minX) +
    Math.abs(candidate.y - center.y) / Math.max(1, bounds.maxY - bounds.minY);
  const currentCrowdPressure = getCrowdPressure(current, otherPositions);
  const candidateCrowdPressure = getCrowdPressure(candidate, otherPositions);
  const openSpaceScore = currentCrowdPressure - candidateCrowdPressure;
  const edgePressure = getEdgePressure(candidate, layout);

  if (!needsCorrection) {
    const roamNoise = Math.random() * 0.35;

    return roamNoise - normalizedCenterDistance * 0.18 - edgePressure * 3.6;
  }

  return (
    openSpaceScore * 1.55 - normalizedCenterDistance * 0.32 - edgePressure * 5.4
  );
}

function getCrowdPressure(point: PlazaPoint, otherPositions: PlazaPoint[]) {
  return otherPositions.reduce((pressure, otherPosition) => {
    const normalizedDistance =
      Math.abs(point.x - otherPosition.x) / 58 +
      Math.abs(point.y - otherPosition.y) / 40;

    if (normalizedDistance < 1.15) {
      return pressure + (1.15 - normalizedDistance) * 0.8;
    }

    return pressure;
  }, 0);
}

function getEdgePressure(point: PlazaPoint, layout: PlazaCrowdLayout) {
  const bounds = getAbsoluteBounds(layout);
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const height = Math.max(1, bounds.maxY - bounds.minY);
  const normalizedX = (point.x - bounds.minX) / width;
  const normalizedY = (point.y - bounds.minY) / height;
  const edgeDistance = Math.min(
    normalizedX,
    1 - normalizedX,
    normalizedY,
    1 - normalizedY,
  );

  if (edgeDistance >= 0.2) {
    return 0;
  }

  return 0.2 - edgeDistance;
}

function getAbsoluteBounds(layout: PlazaCrowdLayout) {
  return {
    maxX: layout.centerX + layout.bounds.maxX,
    maxY: layout.centerY + layout.bounds.maxY,
    minX: layout.centerX + layout.bounds.minX,
    minY: layout.centerY + layout.bounds.minY,
  };
}

function getLayoutCenter(layout: PlazaCrowdLayout) {
  const bounds = getAbsoluteBounds(layout);

  return {
    x: (bounds.minX + bounds.maxX) * 0.5,
    y: (bounds.minY + bounds.maxY) * 0.5,
  };
}

function clampToLayoutBounds(point: PlazaPoint, layout: PlazaCrowdLayout) {
  const bounds = getAbsoluteBounds(layout);

  return {
    x: clamp(point.x, bounds.minX, bounds.maxX),
    y: clamp(point.y, bounds.minY, bounds.maxY),
  };
}

function getRandomGatherPoint(x: number, y: number) {
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random());

  return {
    x: x + Math.cos(angle) * GATHER_TARGET_RADIUS_X * radius,
    y: y + Math.sin(angle) * GATHER_TARGET_RADIUS_Y * radius,
  };
}

function shuffle<T>(items: T[]) {
  const shuffledItems = [...items];

  for (let index = shuffledItems.length - 1; index > 0; index -= 1) {
    const targetIndex = Math.floor(Math.random() * (index + 1));
    [shuffledItems[index], shuffledItems[targetIndex]] = [
      shuffledItems[targetIndex],
      shuffledItems[index],
    ];
  }

  return shuffledItems;
}

function getBoundedStep(
  current: number,
  min: number,
  max: number,
  maxStep: number,
) {
  const availableMin = Math.max(min, current - maxStep);
  const availableMax = Math.min(max, current + maxStep);

  return randomBetween(availableMin, availableMax);
}

function nextCommandId(commandIdRef: MutableRefObject<number>) {
  commandIdRef.current += 1;

  return commandIdRef.current;
}

function randomInt(min: number, max: number) {
  return Math.floor(randomBetween(min, max + 1));
}

function randomBetween(min: number, max: number) {
  return Math.random() * (max - min) + min;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

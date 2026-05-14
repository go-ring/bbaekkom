import Sound from 'react-native-sound';

export type BackgroundMusicTrack = 'main' | 'conversation';

const TRACK_FILES: Record<BackgroundMusicTrack, string> = {
  conversation: 'conversation_bgm.mp3',
  main: 'main_bgm.mp3',
};
const BACKGROUND_MUSIC_TRACKS: BackgroundMusicTrack[] = ['main', 'conversation'];

const MAX_DUCKED_VOLUME = 0.4;
const DUCKED_VOLUME_RATIO = 0.6;
const DEFAULT_BACKGROUND_MUSIC_VOLUME = 0.32;
const LOOP_FADE_MS = 1400;
const TRANSITION_FADE_MS = 700;
const FADE_STEP_MS = 70;

let currentTrack: BackgroundMusicTrack | null = null;
let currentSound: Sound | null = null;
let requestedTrack: BackgroundMusicTrack | null = null;
let isDucked = false;
let isBackgroundMusicEnabled = true;
let backgroundMusicVolume = DEFAULT_BACKGROUND_MUSIC_VOLUME;
let fadeLevel = 1;
let fadeInterval: ReturnType<typeof setInterval> | null = null;
let loopFadeTimeout: ReturnType<typeof setTimeout> | null = null;
let playbackCycleId = 0;
let transitionId = 0;

Sound.setCategory('Playback', true);

export async function preloadBackgroundMusicAssets() {
  await Promise.allSettled(
    BACKGROUND_MUSIC_TRACKS.map(
      (track) =>
        new Promise<void>((resolve) => {
          const sound = new Sound(
            TRACK_FILES[track],
            Sound.MAIN_BUNDLE,
            () => {
              sound.release();
              resolve();
            },
          );
        }),
    ),
  );
}

export function playBackgroundMusic(track: BackgroundMusicTrack) {
  requestedTrack = track;

  if (!isBackgroundMusicEnabled) {
    fadeOutAndStopCurrentSound();
    return;
  }

  if (currentTrack === track && currentSound) {
    currentSound.setVolume(getVolume());
    return;
  }

  transitionToTrack(track);
}

function transitionToTrack(track: BackgroundMusicTrack) {
  const nextTransitionId = transitionId + 1;
  transitionId = nextTransitionId;

  if (!currentSound) {
    loadAndPlayTrack(track, nextTransitionId);
    return;
  }

  clearLoopFadeTimer();
  fadeTo(0, TRANSITION_FADE_MS, () => {
    if (!canUseTransition(nextTransitionId, track)) {
      return;
    }

    stopCurrentSoundImmediately();
    loadAndPlayTrack(track, nextTransitionId);
  });
}

function loadAndPlayTrack(
  track: BackgroundMusicTrack,
  activeTransitionId: number,
) {
  const sound = new Sound(TRACK_FILES[track], Sound.MAIN_BUNDLE, (error) => {
    if (error || !canUseTransition(activeTransitionId, track)) {
      sound.release();
      return;
    }

    currentTrack = track;
    currentSound = sound;

    sound.setNumberOfLoops(0);
    startLoopCycle(sound, track);
  });
}

export function setBackgroundMusicDucked(ducked: boolean) {
  isDucked = ducked;

  applyCurrentVolume();
}

export function setBackgroundMusicVolumeValue(volume: number) {
  backgroundMusicVolume = clampVolume(volume);
  applyCurrentVolume();
}

export function setBackgroundMusicEnabledValue(enabled: boolean) {
  isBackgroundMusicEnabled = enabled;

  if (!enabled) {
    fadeOutAndStopCurrentSound();
    return;
  }

  if (requestedTrack) {
    playBackgroundMusic(requestedTrack);
  }
}

export function stopBackgroundMusic() {
  requestedTrack = null;
  fadeOutAndStopCurrentSound();
}

export function stopBackgroundMusicImmediately() {
  requestedTrack = null;
  transitionId += 1;
  stopCurrentSoundImmediately();
}

function fadeOutAndStopCurrentSound() {
  const nextTransitionId = transitionId + 1;
  transitionId = nextTransitionId;
  clearLoopFadeTimer();

  if (!currentSound) {
    return;
  }

  fadeTo(0, TRANSITION_FADE_MS, () => {
    if (transitionId === nextTransitionId) {
      stopCurrentSoundImmediately();
    }
  });
}

function stopCurrentSoundImmediately() {
  const sound = currentSound;

  clearLoopTimers();
  currentTrack = null;
  currentSound = null;
  fadeLevel = 1;
  playbackCycleId += 1;

  if (!sound) {
    return;
  }

  sound.stop(() => {
    sound.release();
  });
}

function getVolume() {
  const baseVolume = getBaseVolume();

  return baseVolume * fadeLevel;
}

function getBaseVolume() {
  if (!isDucked) {
    return backgroundMusicVolume;
  }

  return Math.min(
    MAX_DUCKED_VOLUME,
    backgroundMusicVolume * DUCKED_VOLUME_RATIO,
  );
}

function applyCurrentVolume() {
  if (currentTrack && currentSound) {
    currentSound.setVolume(getVolume());
  }
}

function startLoopCycle(sound: Sound, track: BackgroundMusicTrack) {
  const cycleId = playbackCycleId + 1;
  playbackCycleId = cycleId;
  clearLoopTimers();

  fadeLevel = 0;
  applyCurrentVolume();
  fadeTo(1, LOOP_FADE_MS);

  const durationMs = sound.getDuration() * 1000;
  if (durationMs > LOOP_FADE_MS * 2) {
    loopFadeTimeout = setTimeout(() => {
      if (isActiveCycle(sound, track, cycleId)) {
        fadeTo(0, LOOP_FADE_MS);
      }
    }, durationMs - LOOP_FADE_MS);
  }

  sound.play(() => {
    if (!isActiveCycle(sound, track, cycleId)) {
      return;
    }

    sound.setCurrentTime(0);
    startLoopCycle(sound, track);
  });
}

function fadeTo(
  targetLevel: number,
  durationMs: number,
  onComplete?: () => void,
) {
  if (fadeInterval) {
    clearInterval(fadeInterval);
  }

  const startLevel = fadeLevel;
  const startedAt = Date.now();

  fadeInterval = setInterval(() => {
    const elapsedRatio = Math.min((Date.now() - startedAt) / durationMs, 1);
    fadeLevel = startLevel + (targetLevel - startLevel) * elapsedRatio;
    applyCurrentVolume();

    if (elapsedRatio >= 1 && fadeInterval) {
      clearInterval(fadeInterval);
      fadeInterval = null;
      onComplete?.();
    }
  }, FADE_STEP_MS);
}

function clearLoopTimers() {
  if (fadeInterval) {
    clearInterval(fadeInterval);
    fadeInterval = null;
  }

  clearLoopFadeTimer();
}

function clearLoopFadeTimer() {
  if (loopFadeTimeout) {
    clearTimeout(loopFadeTimeout);
    loopFadeTimeout = null;
  }
}

function isActiveCycle(
  sound: Sound,
  track: BackgroundMusicTrack,
  cycleId: number,
) {
  return (
    currentSound === sound &&
    currentTrack === track &&
    requestedTrack === track &&
    isBackgroundMusicEnabled &&
    playbackCycleId === cycleId
  );
}

function canUseTransition(
  activeTransitionId: number,
  track: BackgroundMusicTrack,
) {
  return (
    transitionId === activeTransitionId &&
    requestedTrack === track &&
    isBackgroundMusicEnabled
  );
}

function clampVolume(volume: number) {
  if (Number.isNaN(volume)) {
    return DEFAULT_BACKGROUND_MUSIC_VOLUME;
  }

  return Math.min(Math.max(volume, 0), 1);
}

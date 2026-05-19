import RNFS from 'react-native-fs';
import { create } from 'zustand';
import { setCharacterVoiceVolumeValue } from '../ai/ttsAudioPlayback';
import {
  setBackgroundMusicEnabledValue,
  setBackgroundMusicVolumeValue,
} from '../audio/backgroundMusic';

const SETTINGS_PATH = `${RNFS.DocumentDirectoryPath}/audio-settings.json`;
const DEFAULT_BACKGROUND_MUSIC_ENABLED = true;
const DEFAULT_BACKGROUND_MUSIC_VOLUME = 0.32;
const DEFAULT_CHARACTER_VOICE_VOLUME = 1;
const PERSIST_DEBOUNCE_MS = 250;

let persistTimeout: ReturnType<typeof setTimeout> | null = null;

type PersistedAudioSettings = {
  backgroundMusicEnabled?: boolean;
  backgroundMusicVolume?: number;
  characterVoiceVolume?: number;
};

type AudioSettingsState = {
  backgroundMusicEnabled: boolean;
  backgroundMusicVolume: number;
  characterVoiceVolume: number;
  hasLoadedAudioSettings: boolean;
  loadAudioSettings: () => Promise<void>;
  setBackgroundMusicEnabled: (enabled: boolean) => void;
  setBackgroundMusicVolume: (volume: number) => void;
  setCharacterVoiceVolume: (volume: number) => void;
};

export const useAudioSettingsStore = create<AudioSettingsState>((set, get) => ({
  backgroundMusicEnabled: DEFAULT_BACKGROUND_MUSIC_ENABLED,
  backgroundMusicVolume: DEFAULT_BACKGROUND_MUSIC_VOLUME,
  characterVoiceVolume: DEFAULT_CHARACTER_VOICE_VOLUME,
  hasLoadedAudioSettings: false,
  loadAudioSettings: async () => {
    if (get().hasLoadedAudioSettings) {
      return;
    }

    try {
      if (!(await RNFS.exists(SETTINGS_PATH))) {
        set({ hasLoadedAudioSettings: true });
        return;
      }

      const rawSettings = await RNFS.readFile(SETTINGS_PATH, 'utf8');
      const settings = JSON.parse(rawSettings) as PersistedAudioSettings;
      const nextBackgroundMusicVolume = normalizeVolume(
        settings.backgroundMusicVolume,
        DEFAULT_BACKGROUND_MUSIC_VOLUME,
      );
      const nextBackgroundMusicEnabled =
        settings.backgroundMusicEnabled ?? DEFAULT_BACKGROUND_MUSIC_ENABLED;
      const nextCharacterVoiceVolume = normalizeVolume(
        settings.characterVoiceVolume,
        DEFAULT_CHARACTER_VOICE_VOLUME,
      );

      set({
        backgroundMusicEnabled: nextBackgroundMusicEnabled,
        backgroundMusicVolume: nextBackgroundMusicVolume,
        characterVoiceVolume: nextCharacterVoiceVolume,
        hasLoadedAudioSettings: true,
      });
      setBackgroundMusicEnabledValue(nextBackgroundMusicEnabled);
      setBackgroundMusicVolumeValue(nextBackgroundMusicVolume);
      setCharacterVoiceVolumeValue(nextCharacterVoiceVolume);
    } catch {
      set({ hasLoadedAudioSettings: true });
    }
  },
  setBackgroundMusicEnabled: (enabled) => {
    set({ backgroundMusicEnabled: enabled });
    setBackgroundMusicEnabledValue(enabled);
    persistAudioSettingsSoon({
      backgroundMusicEnabled: enabled,
      backgroundMusicVolume: get().backgroundMusicVolume,
      characterVoiceVolume: get().characterVoiceVolume,
    });
  },
  setBackgroundMusicVolume: (volume) => {
    const nextVolume = normalizeVolume(volume, DEFAULT_BACKGROUND_MUSIC_VOLUME);

    set({ backgroundMusicVolume: nextVolume });
    setBackgroundMusicVolumeValue(nextVolume);
    persistAudioSettingsSoon({
      backgroundMusicEnabled: get().backgroundMusicEnabled,
      backgroundMusicVolume: nextVolume,
      characterVoiceVolume: get().characterVoiceVolume,
    });
  },
  setCharacterVoiceVolume: (volume) => {
    const nextVolume = normalizeVolume(volume, DEFAULT_CHARACTER_VOICE_VOLUME);

    set({ characterVoiceVolume: nextVolume });
    setCharacterVoiceVolumeValue(nextVolume);
    persistAudioSettingsSoon({
      backgroundMusicEnabled: get().backgroundMusicEnabled,
      backgroundMusicVolume: get().backgroundMusicVolume,
      characterVoiceVolume: nextVolume,
    });
  },
}));

function normalizeVolume(value: unknown, fallback: number) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return fallback;
  }

  return Math.min(Math.max(value, 0), 1);
}

function persistAudioSettingsSoon(settings: PersistedAudioSettings) {
  if (persistTimeout) {
    clearTimeout(persistTimeout);
  }

  persistTimeout = setTimeout(() => {
    persistTimeout = null;
    RNFS.writeFile(SETTINGS_PATH, JSON.stringify(settings), 'utf8').catch(
      () => undefined,
    );
  }, PERSIST_DEBOUNCE_MS);
}

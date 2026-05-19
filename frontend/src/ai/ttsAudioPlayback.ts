import RNFS from 'react-native-fs';
import SoundPlayer from 'react-native-sound-player';
import { setBackgroundMusicDucked } from '../audio/backgroundMusic';
import type { ChatConversationTts } from '../types/conversation';

let currentAudioPath: string | null = null;
let playbackSubscription: { remove: () => void } | null = null;
let currentPlaybackResolve: (() => void) | null = null;
let characterVoiceVolume = 1;

export function setCharacterVoiceVolumeValue(volume: number) {
  characterVoiceVolume = clampVolume(volume);

  try {
    SoundPlayer.setVolume(characterVoiceVolume);
  } catch {
    // 재생 중인 TTS가 없으면 네이티브 플레이어가 볼륨 변경을 거부할 수 있어 무시합니다.
  }
}

function getTtsFileExtension(contentType: string) {
  switch (contentType) {
    case 'audio/mpeg':
      return 'mp3';
    case 'audio/mp4':
      return 'mp4';
    case 'audio/aac':
      return 'aac';
    case 'audio/wav':
    case 'audio/x-wav':
      return 'wav';
    case 'audio/ogg':
      return 'ogg';
    case 'audio/webm':
      return 'webm';
    default:
      return 'mp3';
  }
}

function createTempTtsPath(contentType: string) {
  const extension = getTtsFileExtension(contentType);
  return `${RNFS.CachesDirectoryPath}/conversation-tts-${Date.now()}.${extension}`;
}

async function deleteTempAudioFile(audioPath: string | null) {
  if (!audioPath) {
    return;
  }

  try {
    if (await RNFS.exists(audioPath)) {
      await RNFS.unlink(audioPath);
    }
  } catch {
    // 임시 TTS 파일 삭제 실패가 다음 재생을 막지 않도록 무시합니다.
  }
}

export async function stopConversationTts() {
  const audioPathToDelete = currentAudioPath;
  const resolvePlayback = currentPlaybackResolve;

  setBackgroundMusicDucked(false);
  currentAudioPath = null;
  currentPlaybackResolve = null;
  playbackSubscription?.remove();
  playbackSubscription = null;
  resolvePlayback?.();

  try {
    SoundPlayer.stop();
  } catch {
    // 재생 중인 TTS가 없어도 정리 흐름이 막히지 않도록 무시합니다.
  }

  await deleteTempAudioFile(audioPathToDelete);
}

export async function playConversationTts(tts: ChatConversationTts | null) {
  if (!tts?.base64) {
    return;
  }

  await stopConversationTts();

  const audioPath = createTempTtsPath(tts.contentType);
  currentAudioPath = audioPath;

  await RNFS.writeFile(audioPath, tts.base64, 'base64');

  const playbackPromise = new Promise<void>((resolve) => {
    currentPlaybackResolve = resolve;
    playbackSubscription = SoundPlayer.addEventListener(
      'FinishedPlaying',
      () => {
        const resolvePlayback = currentPlaybackResolve;

        currentPlaybackResolve = null;
        playbackSubscription?.remove();
        playbackSubscription = null;

        if (currentAudioPath === audioPath) {
          currentAudioPath = null;
        }

        deleteTempAudioFile(audioPath).catch(() => undefined);
        resolvePlayback?.();
      },
    );
  });

  try {
    setBackgroundMusicDucked(true);
    SoundPlayer.setVolume(characterVoiceVolume);
    SoundPlayer.playUrl(`file://${audioPath}`);
  } catch (error) {
    setBackgroundMusicDucked(false);
    currentPlaybackResolve = null;
    playbackSubscription?.remove();
    playbackSubscription = null;

    if (currentAudioPath === audioPath) {
      currentAudioPath = null;
    }

    await deleteTempAudioFile(audioPath);
    throw error;
  }

  await playbackPromise;
  setBackgroundMusicDucked(false);
}

function clampVolume(volume: number) {
  if (Number.isNaN(volume)) {
    return 1;
  }

  return Math.min(Math.max(volume, 0), 1);
}

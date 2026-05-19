import RNFS from 'react-native-fs';

const OBJECT_CAPTURE_GUIDE_SEEN_PATH = `${RNFS.DocumentDirectoryPath}/object-capture-guide-seen`;

export async function hasSeenObjectCaptureGuide() {
  return RNFS.exists(OBJECT_CAPTURE_GUIDE_SEEN_PATH);
}

export async function markObjectCaptureGuideSeen() {
  await RNFS.writeFile(OBJECT_CAPTURE_GUIDE_SEEN_PATH, 'true', 'utf8');
}

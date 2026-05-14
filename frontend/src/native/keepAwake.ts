import { NativeModules, Platform } from 'react-native';

type KeepAwakeModule = {
  setEnabled: (enabled: boolean) => void;
};

const keepAwakeModule = NativeModules.KeepAwake as
  | KeepAwakeModule
  | undefined;

export function setKeepScreenAwakeEnabled(enabled: boolean) {
  if (Platform.OS !== 'android') {
    return;
  }

  keepAwakeModule?.setEnabled(enabled);
}

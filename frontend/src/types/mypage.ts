import type { ReactNode, RefObject } from 'react';
import type { TextInput } from 'react-native';
import type {
  DeleteProfileResult,
  NotificationSettingsData,
  ProfileDetail,
  TogglePushNotificationData,
  UpdateProfileResult,
} from './profile';
import type { ScreenName } from './navigation';

export type MyPageProfileDetail = ProfileDetail;

export type UpdateProfileRequest = {
  name?: string;
  birthDate?: string;
  gender?: 'MALE' | 'FEMALE';
  developmentLevel?: number;
};

export type UpdateMyPageProfileResult = UpdateProfileResult;

export type EditableProfileGender = 'MALE' | 'FEMALE' | null;

export type ProfileEditModalProps = {
  visible: boolean;
  profile: MyPageProfileDetail;
  isSaving: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (payload: UpdateProfileRequest) => Promise<void>;
};

export type ProfileEditSelectionCardProps = {
  label: string;
  active: boolean;
  onPress: () => void;
};

export type MyPageMenuItemProps = {
  label: string;
  onPress?: () => void;
  showChevron?: boolean;
  destructive?: boolean;
};

export type PinEditModalProps = {
  isVerifying: boolean;
  isSaving: boolean;
  onVerify: (currentPin: string) => Promise<void>;
  onSubmit: (nextPin: string) => Promise<void>;
};

export type ModernPinInputProps = {
  label: string;
  inputRef: RefObject<TextInput | null>;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  isActive: boolean;
  errorMessage: string | null;
  onBlur: () => void;
  onFocus: () => void;
  onPress: () => void;
};

export type ProfileColorTone = 'blue' | 'yellow' | 'pink' | 'green';

export type ProfileAvatarProps = {
  color?: ProfileColorTone;
  colorTone?: ProfileColorTone;
  faceSize?: 'default' | 'small';
  size?: number;
  sizeClassName?: string;
};

export type ProfileFaceIconProps = {
  colorTone: ProfileColorTone;
  faceSize: 'default' | 'small';
  size?: number;
};

export type SettingToggleProps = {
  value: boolean;
  onValueChange: (value: boolean) => void;
};

export type WithdrawModalProps = {
  visible: boolean;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
};

export type ProfileScreenProps = {
  navigate: (screen: ScreenName) => void;
};

export type ProfileSettingsScreenProps = {
  navigate: (screen: ScreenName) => void;
};

export type SettingsScreenProps = {
  navigate: (screen: ScreenName) => void;
};

export type SettingsSectionProps = {
  title: string;
  children: ReactNode;
};

export type DeleteMyPageProfileResult = DeleteProfileResult;

export type MyPageNotificationSettingsData = NotificationSettingsData;

export type ToggleMyPagePushNotificationData = TogglePushNotificationData;

export type VerifyPinPayload = {
  pin: string;
};

export type UpdatePinPayload = {
  pin: string;
};

export type UpdatePinVariables = {
  nextPin: string;
};

export type UpdateMyPageProfileVariables = {
  profileId: number;
  payload: UpdateProfileRequest;
};

export type WithdrawAccountResult = null;

export type LogoutResult = null;

import { View } from 'react-native';
import Face1Icon from '../../assets/icons/profile/face1.svg';
import Face2Icon from '../../assets/icons/profile/face2.svg';
import Face3Icon from '../../assets/icons/profile/face3.svg';
import type {
  ProfileAvatarProps,
  ProfileColorTone,
  ProfileFaceIconProps,
} from '../../types/mypage';

function ProfileAvatar({
  color,
  colorTone = 'yellow',
  faceSize = 'default',
  size,
  sizeClassName = 'h-28 w-28',
}: ProfileAvatarProps) {
  const resolvedColorTone = color ?? colorTone;
  const avatarSizeStyle = size
    ? {
        height: size,
        width: size,
      }
    : undefined;

  return (
    <View className="relative">
      {/* Subtle outer shadow layer */}
      <View
        className={`${size ? '' : sizeClassName} absolute -bottom-1 left-0 rounded-full bg-black/5`}
        style={avatarSizeStyle}
      />

      <View
        accessibilityLabel="아이 프로필 캐릭터"
        accessibilityRole="image"
        className={`${size ? '' : sizeClassName} items-center justify-center overflow-hidden rounded-full border-4 border-white ${PROFILE_BG_CLASS[resolvedColorTone]} shadow-sm`}
        style={avatarSizeStyle}
      >
        <FaceIcon
          colorTone={resolvedColorTone}
          faceSize={faceSize}
          size={size}
        />
      </View>
    </View>
  );
}

const PROFILE_BG_CLASS: Record<ProfileColorTone, string> = {
  blue: 'bg-profile-blue',
  yellow: 'bg-profile-yellow',
  pink: 'bg-profile-pink',
  green: 'bg-profile-green',
};

function FaceIcon({
  colorTone,
  faceSize,
  size: avatarSize,
}: ProfileFaceIconProps) {
  const size = avatarSize
    ? getScaledFaceSize(colorTone, avatarSize)
    : FACE_ICON_SIZE[faceSize];

  switch (colorTone) {
    case 'blue':
      return <Face1Icon height={size.face1.height} width={size.face1.width} />;
    case 'yellow':
      return <Face2Icon height={size.face2.height} width={size.face2.width} />;
    case 'pink':
      return <Face3Icon height={size.face3.height} width={size.face3.width} />;
    case 'green':
      return <Face1Icon height={size.face1.height} width={size.face1.width} />;
    default:
      return <Face1Icon height={size.face1.height} width={size.face1.width} />;
  }
}

const FACE_ICON_SIZE = {
  default: {
    face1: { height: 48, width: 78 },
    face2: { height: 58, width: 78 },
    face3: { height: 58, width: 78 },
  },
  small: {
    face1: { height: 23, width: 40 },
    face2: { height: 32, width: 40 },
    face3: { height: 32, width: 40 },
  },
};

function getScaledFaceSize(colorTone: ProfileColorTone, avatarSize: number) {
  const width = Math.round(avatarSize * 0.82);

  switch (colorTone) {
    case 'blue':
    case 'green':
      return {
        face1: { height: Math.round(width * (48 / 84)), width },
        face2: { height: 0, width: 0 },
        face3: { height: 0, width: 0 },
      };
    case 'yellow':
      return {
        face1: { height: 0, width: 0 },
        face2: { height: Math.round(width * (72 / 89)), width },
        face3: { height: 0, width: 0 },
      };
    case 'pink':
      return {
        face1: { height: 0, width: 0 },
        face2: { height: 0, width: 0 },
        face3: { height: Math.round(width * (69 / 86)), width },
      };
    default:
      return FACE_ICON_SIZE.default;
  }
}

export default ProfileAvatar;

import { Text, View } from 'react-native';

import type { ProfileColorTone } from '../../types/mypage';
import ProfileAvatar from '../mypage/ProfileAvatar';

function ProfileChip({
  colorTone,
  profileName,
}: {
  colorTone: ProfileColorTone;
  profileName: string;
}) {
  return (
    <View className="flex-row items-center">
      <ProfileAvatar colorTone={colorTone} faceSize="small" size={48} />
      <Text
        className="ml-4 flex-1 font-cafe text-2xl leading-8 text-black"
        numberOfLines={1}
      >
        {profileName}
      </Text>
    </View>
  );
}

export default ProfileChip;

import { Text, View } from 'react-native';

import CupCharacter from '../../assets/images/collection/CupCharacter';

function EmptyCharacterState() {
  return (
    <View className="mt-8 rounded-3xl border border-black/5 bg-white px-5 py-12 shadow-sm">
      <View className="self-center rounded-full bg-profile-blue p-6">
        <CupCharacter />
      </View>
      <Text className="mt-6 text-center font-cafe text-lg text-black">
        아직 만난 캐릭터가 없어요.
      </Text>
      <Text className="mt-2 text-center font-cafeAir text-sm leading-5 text-black/55">
        대화를 시작하면 아이와 함께한 친구들이 이곳에 모여요.
      </Text>
    </View>
  );
}

export default EmptyCharacterState;

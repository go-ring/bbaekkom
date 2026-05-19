import { View } from 'react-native';

function CharacterLoadingState() {
  return (
    <View className="flex-1">
      <View className="mb-2">
        <View className="h-7 w-36 rounded-full bg-black/10" />
        <View className="mt-2 h-4 w-56 rounded-full bg-black/10" />
      </View>

      <View className="h-[360px] justify-between rounded-3xl bg-white px-5 py-4 shadow-sm">
        <View className="flex-row items-center justify-between">
          <View>
            <View className="h-3 w-20 rounded-full bg-black/10" />
            <View className="mt-2 h-6 w-32 rounded-full bg-black/10" />
          </View>
          <View className="h-8 w-20 rounded-full bg-profile-yellow/40" />
        </View>
        <View className="h-40 w-40 self-center rounded-3xl bg-background-yellow/70" />
        <View className="gap-2">
          <View className="h-4 w-64 self-center rounded-full bg-black/10" />
          <View className="h-4 w-48 self-center rounded-full bg-black/10" />
        </View>
        <View className="flex-row gap-3">
          <View className="h-12 flex-1 rounded-2xl bg-background-base" />
          <View className="h-12 flex-1 rounded-2xl bg-background-base" />
        </View>
        <View className="flex-row gap-3">
          <View className="h-12 flex-1 rounded-2xl bg-background-base" />
          <View className="h-12 flex-[1.5] rounded-2xl bg-profile-yellow/40" />
        </View>
      </View>

      <View className="mt-2 flex-row gap-2.5">
        {[0, 1, 2, 3].map((index) => (
          <View
            key={index}
            className="h-[92px] w-[92px] rounded-2xl bg-white shadow-sm"
          />
        ))}
      </View>
    </View>
  );
}

export default CharacterLoadingState;

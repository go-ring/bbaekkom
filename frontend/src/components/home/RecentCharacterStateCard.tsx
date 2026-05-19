import { ActivityIndicator, Text, View } from 'react-native';

type RecentCharacterStateCardProps = {
  description: string;
  title: string;
  type: 'loading' | 'error';
};

function RecentCharacterStateCard({
  description,
  title,
  type,
}: RecentCharacterStateCardProps) {
  return (
    <View className="mt-5 rounded-[28px] bg-white px-6 py-7 shadow-sm">
      <View className="mb-5 h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF4C7]">
        {type === 'loading' ? (
          <ActivityIndicator color="#D18A00" />
        ) : (
          <Text className="font-extrabold text-2xl text-[#D18A00]">!</Text>
        )}
      </View>
      <Text className="font-extrabold text-2xl leading-8 text-[#1F2933]">
        {title}
      </Text>
      <Text className="mt-3 font-bold text-base leading-6 text-[#6B7280]">
        {description}
      </Text>
    </View>
  );
}

export default RecentCharacterStateCard;

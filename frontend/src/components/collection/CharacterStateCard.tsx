import { Text, View } from 'react-native';

function CharacterStateCard({
  description,
  title,
  tone = 'default',
}: {
  description: string;
  title: string;
  tone?: 'default' | 'error';
}) {
  return (
    <View className="rounded-3xl bg-white px-5 py-6 shadow-sm">
      <Text
        className={`text-center font-cafe text-base ${
          tone === 'error' ? 'text-error' : 'text-black'
        }`}
      >
        {title}
      </Text>
      <Text className="mt-2 text-center font-cafeAir text-sm text-black/55">
        {description}
      </Text>
    </View>
  );
}

export default CharacterStateCard;

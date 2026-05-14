import { Pressable, Text, View } from 'react-native';

type DetailHeaderProps = {
  title: string;
  onBack: () => void;
  theme?: 'white' | 'transparent';
};

function DetailHeader({ title, onBack, theme = 'white' }: DetailHeaderProps) {
  const backgroundClassName = theme === 'white' ? 'bg-white' : 'bg-transparent';

  return (
    <View className={`${backgroundClassName} p-6`}>
      <View className="flex-row items-center justify-between px-2">
        <Pressable
          accessibilityLabel="뒤로 가기"
          accessibilityRole="button"
          className="h-12 w-12 items-start justify-center"
          hitSlop={12}
          onPress={onBack}
        >
          <Text className="font-cafe text-4xl leading-10 text-black/40">‹</Text>
        </Pressable>
        <Text className="font-cafe text-2xl text-black">{title}</Text>
        <View className="h-12 w-12" />
      </View>
    </View>
  );
}

export default DetailHeader;

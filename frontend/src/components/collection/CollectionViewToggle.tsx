import { Pressable, Text, View } from 'react-native';

export type CollectionViewMode = 'inventory' | 'plaza';

function CollectionViewToggle({
  activeView,
  onInventoryPress,
  onPlazaPress,
}: {
  activeView: CollectionViewMode;
  onInventoryPress: () => void;
  onPlazaPress: () => void;
}) {
  return (
    <View className="flex-row rounded-full border border-white/70 bg-white/85 p-1 shadow-sm">
      <ToggleButton
        active={activeView === 'plaza'}
        label="광장"
        onPress={onPlazaPress}
      />
      <ToggleButton
        active={activeView === 'inventory'}
        label="도감"
        onPress={onInventoryPress}
      />
    </View>
  );
}

function ToggleButton({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={`${label} 화면 보기`}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      className={`min-w-[62px] rounded-full px-4 py-2 ${
        active ? 'bg-primary' : 'bg-transparent'
      }`}
      disabled={active}
      hitSlop={6}
      onPress={onPress}
    >
      <Text
        className={`text-center font-cafe text-sm ${
          active ? 'text-black' : 'text-black/45'
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export default CollectionViewToggle;

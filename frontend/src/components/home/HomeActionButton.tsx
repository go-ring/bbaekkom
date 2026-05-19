import { ActivityIndicator, Pressable, Text, View } from 'react-native';

type HomeActionButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
};

function HomeActionButton({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
}: HomeActionButtonProps) {
  const isPrimary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className="mt-5"
      disabled={disabled}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`flex-row items-center justify-center rounded-[18px] px-5 py-4 ${
            isPrimary
              ? pressed || disabled
                ? 'bg-button-yellowPressed'
                : 'bg-secondary'
              : pressed || disabled
                ? 'bg-[#E5E7EB]'
                : 'bg-[#F1F5F9]'
          }`}
        >
          {disabled ? <ActivityIndicator color="#3B2A00" /> : null}
          <Text
            className={`font-extrabold text-lg ${
              disabled ? 'ml-2' : ''
            } ${isPrimary ? 'text-[#3B2A00]' : 'text-[#1F2933]'}`}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export default HomeActionButton;

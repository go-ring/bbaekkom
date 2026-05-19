import { Pressable, Text, View } from 'react-native';

export type ButtonTone = 'yellow' | 'blue' | 'pink' | 'green';

export type ButtonProps = {
  label: string;
  tone?: ButtonTone;
  onPress?: () => void;
  disabled?: boolean;
};

const ACTIVE_CLASS_NAMES: Record<ButtonTone, string> = {
  yellow: 'bg-profile-yellow',
  blue: 'bg-profile-blue',
  pink: 'bg-profile-pink',
  green: 'bg-profile-green',
};

const PRESSED_CLASS_NAMES: Record<ButtonTone, string> = {
  yellow: 'bg-button-yellowPressed',
  blue: 'bg-button-bluePressed',
  pink: 'bg-button-pinkPressed',
  green: 'bg-button-greenPressed',
};

function Button({
  label,
  tone = 'yellow',
  onPress,
  disabled = false,
}: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className="w-full"
      disabled={disabled}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`w-full flex-row items-center justify-center rounded-full px-8 py-6 ${
            disabled
              ? 'bg-zinc-400'
              : pressed
                ? PRESSED_CLASS_NAMES[tone]
                : ACTIVE_CLASS_NAMES[tone]
          }`}
        >
          <Text
            className={`font-extrabold text-lg ${disabled ? 'text-white' : 'text-black'}`}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

export default Button;

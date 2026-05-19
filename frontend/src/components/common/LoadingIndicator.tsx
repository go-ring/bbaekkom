import { ActivityIndicator, Text, View } from 'react-native';

type LoadingIndicatorProps = {
  className?: string;
  label?: string;
};

function LoadingIndicator({
  className = '',
  label = '불러오는 중이에요.',
}: LoadingIndicatorProps) {
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      className={`items-center justify-center gap-3 ${className}`}
    >
      <ActivityIndicator color="#FFD21E" size="large" />
      {label ? (
        <Text className="font-bold text-sm text-black/45">{label}</Text>
      ) : null}
    </View>
  );
}

export default LoadingIndicator;

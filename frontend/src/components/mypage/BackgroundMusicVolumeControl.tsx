import { useState } from 'react';
import {
  type LayoutChangeEvent,
  Pressable,
  Text,
  type GestureResponderEvent,
  View,
} from 'react-native';

type BackgroundMusicVolumeControlProps = {
  disabled?: boolean;
  value: number;
  onChange: (value: number) => void;
};

function BackgroundMusicVolumeControl({
  disabled = false,
  value,
  onChange,
}: BackgroundMusicVolumeControlProps) {
  const [trackWidth, setTrackWidth] = useState(0);
  const percentage = Math.round(value * 100);

  function handleTrackLayout(event: LayoutChangeEvent) {
    setTrackWidth(event.nativeEvent.layout.width);
  }

  function updateVolumeFromGesture(event: GestureResponderEvent) {
    if (disabled || !trackWidth) {
      return;
    }

    onChange(clamp(event.nativeEvent.locationX / trackWidth, 0, 1));
  }

  function nudgeVolume(delta: number) {
    if (disabled) {
      return;
    }

    onChange(clamp(value + delta, 0, 1));
  }

  return (
    <View className={`bg-white px-8 py-5 ${disabled ? 'opacity-45' : ''}`}>
      <View className="mb-4 flex-row items-center justify-between">
        <Text className="font-bold text-lg text-black">음량</Text>
        <Text className="font-bold text-base text-black/45">{percentage}%</Text>
      </View>

      <View className="flex-row items-center gap-4">
        <Pressable
          accessibilityLabel="배경음악 음량 낮추기"
          accessibilityRole="button"
          className="h-10 w-10 items-center justify-center rounded-full bg-background-base"
          disabled={disabled}
          onPress={() => nudgeVolume(-0.05)}
        >
          <Text className="font-bold text-2xl leading-7 text-black/55">-</Text>
        </Pressable>

        <View
          className="h-10 flex-1 justify-center"
          onLayout={handleTrackLayout}
          onMoveShouldSetResponder={() => true}
          onResponderGrant={updateVolumeFromGesture}
          onResponderMove={updateVolumeFromGesture}
          onStartShouldSetResponder={() => true}
        >
          <View className="h-2 overflow-hidden rounded-full bg-black/10">
            <View
              className="h-full rounded-full bg-primary"
              style={{ width: `${percentage}%` }}
            />
          </View>
          <View
            className="absolute h-6 w-6 rounded-full border-2 border-white bg-primary shadow-sm"
            pointerEvents="none"
            style={{
              left: `${percentage}%`,
              marginLeft: -12,
            }}
          />
        </View>

        <Pressable
          accessibilityLabel="배경음악 음량 높이기"
          accessibilityRole="button"
          className="h-10 w-10 items-center justify-center rounded-full bg-background-base"
          disabled={disabled}
          onPress={() => nudgeVolume(0.05)}
        >
          <Text className="font-bold text-2xl leading-7 text-black/55">+</Text>
        </Pressable>
      </View>
    </View>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export default BackgroundMusicVolumeControl;

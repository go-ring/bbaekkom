import { useEffect, useRef, useState } from 'react';
import type { GestureResponderEvent } from 'react-native';
import { Modal, Pressable, Switch, Text, View } from 'react-native';

const MINUTES_PER_DAY = 24 * 60;
const SWIPE_THRESHOLD = 12;

function TimerModal({
  visible,
  minutes,
  sleepTime,
  onChangeMinutes,
  onChangeSleepTime,
  onClose,
}: {
  visible: boolean;
  minutes: number;
  sleepTime: string | null;
  onChangeMinutes: (minutes: number) => void;
  onChangeSleepTime: (sleepTime: string | null) => void;
  onClose: () => void;
}) {
  const decrease = () => onChangeMinutes(Math.max(5, minutes - 5));
  const increase = () => onChangeMinutes(Math.min(60, minutes + 5));
  const initial = parseSleepTime(sleepTime) ?? getCurrentSleepTime();
  const [bedtimeHour, setBedtimeHour] = useState(initial.hour);
  const [bedtimeMinute, setBedtimeMinute] = useState(initial.minute);
  const [isBedtimeEnabled, setIsBedtimeEnabled] = useState(sleepTime !== null);

  useEffect(() => {
    if (!visible) {
      return;
    }

    const next = parseSleepTime(sleepTime) ?? getCurrentSleepTime();
    setBedtimeHour(next.hour);
    setBedtimeMinute(next.minute);
    setIsBedtimeEnabled(sleepTime !== null);
  }, [sleepTime, visible]);

  const handleClose = () => {
    if (isBedtimeEnabled) {
      onChangeSleepTime(formatSleepTime(bedtimeHour, bedtimeMinute));
    } else {
      onChangeSleepTime(null);
    }
    onClose();
  };

  const toggleBedtime = (value: boolean) => {
    setIsBedtimeEnabled(value);
    if (!value) {
      onChangeSleepTime(null);
    }
  };

  const adjustBedtime = (deltaMinutes: number) => {
    const currentTotalMinutes = bedtimeHour * 60 + bedtimeMinute;
    const nextTotalMinutes =
      (currentTotalMinutes + deltaMinutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;

    setBedtimeHour(Math.floor(nextTotalMinutes / 60));
    setBedtimeMinute(nextTotalMinutes % 60);
    setIsBedtimeEnabled(true);
  };

  return (
    <Modal
      animationType="fade"
      onRequestClose={handleClose}
      transparent
      visible={visible}
    >
      <View className="flex-1 items-center justify-center bg-black/35 px-8">
        <View className="w-full rounded-3xl bg-white p-6 shadow-sm">
          <View className="flex-row items-center justify-between">
            <View>
              <Text className="font-cafe text-3xl text-black">타이머</Text>
              <Text className="mt-1 font-cafeAir text-sm text-black/55">
                대화 시간과 취침 시간을 설정해요.
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              className="h-9 w-9 items-center justify-center rounded-full bg-background-base"
              onPress={handleClose}
            >
              <Text className="font-cafe text-xl text-black/50">×</Text>
            </Pressable>
          </View>

          <View className="mt-7 px-4 py-2">
            <Text className="mb-3 text-center font-cafe text-base text-black/60">
              대화 지속 시간
            </Text>
            <View className="flex-row items-center justify-center gap-4">
              <RoundControl label="-" onPress={decrease} />
              <View className="rounded-full bg-white px-8 py-3">
                <Text className="font-cafe text-3xl text-black">
                  {minutes}분
                </Text>
              </View>
              <RoundControl label="+" onPress={increase} />
            </View>
          </View>

          <View className="mt-6 rounded-2xl bg-background-base p-4">
            <View className="flex-row items-center justify-between gap-3">
              <View className="flex-1">
                <Text className="font-cafe text-lg text-black">취침 시간</Text>
                <Text className="mt-1 font-cafeAir text-xs text-black/50">
                  시간이 되면 AI가 취침을 유도해요
                </Text>
              </View>
              <Switch
                onValueChange={toggleBedtime}
                thumbColor={isBedtimeEnabled ? '#f59e0b' : '#9ca3af'}
                trackColor={{ false: '#d1d5db', true: '#fde68a' }}
                value={isBedtimeEnabled}
              />
            </View>

            {isBedtimeEnabled && (
              <View className="mt-5 items-center">
                <View className="flex-row items-center justify-center gap-4">
                  <TimeSpinner
                    label="시"
                    onDecrease={() => adjustBedtime(-60)}
                    onIncrease={() => adjustBedtime(60)}
                    value={String(bedtimeHour).padStart(2, '0')}
                  />
                  <Text className="mb-6 font-cafe text-3xl text-black/50">
                    :
                  </Text>
                  <TimeSpinner
                    label="분"
                    onDecrease={() => adjustBedtime(-1)}
                    onIncrease={() => adjustBedtime(1)}
                    value={String(bedtimeMinute).padStart(2, '0')}
                  />
                </View>
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function TimeSpinner({
  label,
  onDecrease,
  onIncrease,
  value,
}: {
  label: string;
  onDecrease: () => void;
  onIncrease: () => void;
  value: string;
}) {
  const touchStartYRef = useRef<number | null>(null);

  const handleTouchStart = (event: GestureResponderEvent) => {
    touchStartYRef.current = event.nativeEvent.pageY;
  };
  const handleTouchEnd = (event: GestureResponderEvent) => {
    if (touchStartYRef.current === null) {
      return;
    }

    const deltaY = event.nativeEvent.pageY - touchStartYRef.current;
    touchStartYRef.current = null;

    if (Math.abs(deltaY) < SWIPE_THRESHOLD) {
      return;
    }

    if (deltaY < 0) {
      onIncrease();
      return;
    }

    onDecrease();
  };

  return (
    <View className="items-center">
      <ArrowControl label="▲" onPress={onIncrease} />
      <Pressable
        accessibilityRole="adjustable"
        className="my-2 h-20 w-24 items-center justify-center rounded-3xl bg-white"
        onTouchEnd={handleTouchEnd}
        onTouchStart={handleTouchStart}
      >
        <Text className="font-cafe text-4xl text-black">{value}</Text>
      </Pressable>
      <ArrowControl label="▼" onPress={onDecrease} />
      <Text className="mt-2 font-cafe text-sm text-black/50">{label}</Text>
    </View>
  );
}

function ArrowControl({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      className="h-10 w-16 items-center justify-center rounded-full bg-profile-yellow"
      onPress={onPress}
    >
      <Text className="font-cafe text-lg text-black">{label}</Text>
    </Pressable>
  );
}

function RoundControl({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      className="h-10 w-10 items-center justify-center rounded-full bg-profile-yellow"
      onPress={onPress}
    >
      <Text className="font-cafe text-2xl text-black">{label}</Text>
    </Pressable>
  );
}

function parseSleepTime(value: string | null) {
  if (!value) {
    return null;
  }

  const [hour, minute] = value.split(':').map(Number);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) {
    return null;
  }

  return { hour, minute };
}

function formatSleepTime(hour: number, minute: number) {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function getCurrentSleepTime() {
  const now = new Date();

  return {
    hour: now.getHours(),
    minute: now.getMinutes(),
  };
}

export default TimerModal;

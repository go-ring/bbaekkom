import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const PIN_LENGTH = 4;
const NUMBER_KEYS = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '',
  '0',
  'backspace',
];

function PinVerifyModal({
  errorMessage,
  isVerifying,
  onClearError,
  onChangePin,
  onClose,
  onSubmit,
  pin: controlledPin,
  visible,
}: {
  errorMessage: string;
  isVerifying: boolean;
  onClearError?: () => void;
  onChangePin?: (pin: string) => void;
  onClose: () => void;
  onSubmit: (pin: string) => void | Promise<void>;
  pin?: string;
  visible: boolean;
}) {
  const [internalPin, setInternalPin] = useState('');
  const pin = controlledPin ?? internalPin;
  const submitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChangePinRef = useRef(onChangePin);
  const onSubmitRef = useRef(onSubmit);
  const scheduledPinRef = useRef<string | null>(null);
  const submittedPinRef = useRef<string | null>(null);
  const translateY = useSharedValue(600);
  const opacity = useSharedValue(0);
  const hasError = Boolean(errorMessage);

  const updatePin = useCallback((resolvedPin: string) => {
    if (onChangePinRef.current) {
      onChangePinRef.current(resolvedPin);
      return;
    }

    setInternalPin(resolvedPin);
  }, []);

  const clearSubmitTimeout = useCallback(() => {
    if (submitTimeoutRef.current) {
      clearTimeout(submitTimeoutRef.current);
      submitTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    onChangePinRef.current = onChangePin;
  }, [onChangePin]);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    if (visible) {
      updatePin('');
      clearSubmitTimeout();
      scheduledPinRef.current = null;
      submittedPinRef.current = null;
      opacity.value = 0;
      translateY.value = 600;

      const timeoutId = setTimeout(() => {
        opacity.value = withTiming(1, { duration: 220 });
        translateY.value = withTiming(0, {
          duration: 260,
          easing: Easing.out(Easing.cubic),
        });
      }, 16);

      return () => clearTimeout(timeoutId);
    }

    clearSubmitTimeout();
    opacity.value = withTiming(0, { duration: 180 });
    translateY.value = withTiming(600, {
      duration: 200,
      easing: Easing.in(Easing.quad),
    });
  }, [clearSubmitTimeout, opacity, translateY, updatePin, visible]);

  useEffect(() => {
    if (errorMessage) {
      updatePin('');
    }
  }, [errorMessage, updatePin]);

  useEffect(() => {
    if (!visible || pin.length < PIN_LENGTH) {
      clearSubmitTimeout();
      scheduledPinRef.current = null;
      submittedPinRef.current = null;
      return;
    }

    if (
      pin.length !== PIN_LENGTH ||
      isVerifying ||
      scheduledPinRef.current === pin ||
      submittedPinRef.current === pin
    ) {
      return;
    }

    clearSubmitTimeout();
    scheduledPinRef.current = pin;
    submitTimeoutRef.current = setTimeout(() => {
      submitTimeoutRef.current = null;
      scheduledPinRef.current = null;
      submittedPinRef.current = pin;
      Promise.resolve(onSubmitRef.current(pin)).catch(() => undefined);
    }, 120);
  }, [clearSubmitTimeout, isVerifying, pin, visible]);

  useEffect(() => {
    return clearSubmitTimeout;
  }, [clearSubmitTimeout]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const handlePressNumber = (value: string) => {
    if (!value || isVerifying || pin.length >= PIN_LENGTH) {
      return;
    }

    if (hasError) {
      onClearError?.();
    }
    const nextPin = `${pin}${value}`;
    updatePin(nextPin);
  };

  const handleBackspace = () => {
    if (isVerifying || pin.length === 0) {
      return;
    }

    if (hasError) {
      onClearError?.();
    }
    clearSubmitTimeout();
    updatePin(pin.slice(0, -1));
  };

  return (
    <Modal onRequestClose={onClose} transparent visible={visible}>
      <View className="flex-1 justify-end">
        <Animated.View
          className="absolute inset-0 bg-black/40"
          style={backdropStyle}
        >
          <Pressable className="flex-1" onPress={onClose} />
        </Animated.View>

        <Animated.View
          className="rounded-t-[32px] bg-white px-6 pb-8 pt-4"
          style={sheetStyle}
        >
          <View className="mb-12 items-center">
            <View className="h-1.5 w-12 rounded-full bg-zinc-200" />
          </View>

          <View className="items-center">
            <Text className="text-center font-cafe text-2xl text-black">
              현재 PIN을 입력해주세요
            </Text>
            <Text className="mt-3 text-center font-cafeAir text-base text-black/45">
              보호자 확인을 위해 4자리 PIN 번호를 입력해주세요.
            </Text>

            <View className="mt-9 flex-row gap-5">
              {Array.from({ length: PIN_LENGTH }).map((_, index) => (
                <View
                  key={index}
                  className={`h-4 w-4 rounded-full ${
                    pin.length > index ? 'bg-black' : 'bg-zinc-300'
                  }`}
                />
              ))}
            </View>

            {hasError ? (
              <Text className="mt-5 text-center font-cafeAir text-sm text-error">
                {errorMessage}
              </Text>
            ) : (
              <View className="h-10" />
            )}
          </View>

          <View className="mt-8 h-px bg-black/5" />

          <View className="mt-4">
            {chunkKeys(NUMBER_KEYS).map((row, rowIndex) => (
              <View key={rowIndex} className="flex-row">
                {row.map((keyValue) => {
                  if (!keyValue) {
                    return (
                      <View key={`blank-${rowIndex}`} className="h-20 flex-1" />
                    );
                  }

                  const isBackspace = keyValue === 'backspace';

                  return (
                    <Pressable
                      key={keyValue}
                      accessibilityRole="button"
                      className="h-20 flex-1 items-center justify-center"
                      disabled={isVerifying}
                      onPress={
                        isBackspace
                          ? handleBackspace
                          : () => handlePressNumber(keyValue)
                      }
                    >
                      <Text className="font-cafeAir text-4xl text-black">
                        {isBackspace ? '⌫' : keyValue}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

function chunkKeys(keys: string[]) {
  return [
    keys.slice(0, 3),
    keys.slice(3, 6),
    keys.slice(6, 9),
    keys.slice(9, 12),
  ];
}

export default PinVerifyModal;

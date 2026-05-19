import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Modal, Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { usePinModalStore } from '../../store/usePinModalStore';
import type { PinEditModalProps } from '../../types/mypage';

type PinStep = 'verify' | 'new' | 'confirm';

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

function PinEditModal({
  isVerifying,
  isSaving,
  onVerify,
  onSubmit,
}: PinEditModalProps) {
  const [step, setStep] = useState<PinStep>('verify');
  const [isStepSubmitting, setIsStepSubmitting] = useState(false);
  const isOpen = usePinModalStore((state) => state.isOpen);
  const shouldRender = usePinModalStore((state) => state.shouldRender);
  const currentPin = usePinModalStore((state) => state.currentPin);
  const newPin = usePinModalStore((state) => state.newPin);
  const confirmPin = usePinModalStore((state) => state.confirmPin);
  const errorMessage = usePinModalStore((state) => state.errorMessage);
  const close = usePinModalStore((state) => state.close);
  const reset = usePinModalStore((state) => state.reset);
  const setShouldRender = usePinModalStore((state) => state.setShouldRender);
  const setCurrentPin = usePinModalStore((state) => state.setCurrentPin);
  const setNewPin = usePinModalStore((state) => state.setNewPin);
  const setConfirmPin = usePinModalStore((state) => state.setConfirmPin);
  const setErrorMessage = usePinModalStore((state) => state.setErrorMessage);

  const translateY = useSharedValue(600);
  const opacity = useSharedValue(0);

  const activePin =
    step === 'verify' ? currentPin : step === 'new' ? newPin : confirmPin;
  const isBusy = isStepSubmitting || isVerifying || isSaving;

  const stepCopy = useMemo(() => {
    if (step === 'verify') {
      return {
        title: '현재 PIN을 입력해주세요',
        description: '사용 중인 4자리 PIN 번호를 확인할게요.',
      };
    }

    if (step === 'new') {
      return {
        title: '새 PIN을 입력해주세요',
        description: '앞으로 사용할 4자리 PIN 번호를 입력해주세요.',
      };
    }

    return {
      title: '새 PIN을 한 번 더 입력해주세요',
      description: '확인을 위해 같은 번호를 다시 입력해주세요.',
    };
  }, [step]);

  const setActivePin = useCallback(
    (value: string) => {
      if (step === 'verify') {
        setCurrentPin(value);
        return;
      }

      if (step === 'new') {
        setNewPin(value);
        return;
      }

      setConfirmPin(value);
    },
    [setConfirmPin, setCurrentPin, setNewPin, step],
  );

  const resetAndClose = useCallback(() => {
    close();
  }, [close]);

  useEffect(() => {
    if (isOpen) {
      setStep('verify');
      setIsStepSubmitting(false);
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

    opacity.value = withTiming(0, { duration: 180 });
    translateY.value = withTiming(600, {
      duration: 200,
      easing: Easing.in(Easing.quad),
    });

    const timeoutId = setTimeout(() => {
      setShouldRender(false);
      reset();
      setStep('verify');
      setIsStepSubmitting(false);
    }, 210);

    return () => clearTimeout(timeoutId);
  }, [isOpen, opacity, reset, setShouldRender, translateY]);

  useEffect(() => {
    if (!shouldRender) {
      return;
    }

    const backSubscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        resetAndClose();
        return true;
      },
    );

    return () => {
      backSubscription.remove();
    };
  }, [resetAndClose, shouldRender]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const submitFilledPin = useCallback(
    async (pin: string) => {
      if (isStepSubmitting) {
        return;
      }

      setIsStepSubmitting(true);
      setErrorMessage(null);

      try {
        if (step === 'verify') {
          await onVerify(pin);
          setStep('new');
          setNewPin('');
          setConfirmPin('');
          return;
        }

        if (step === 'new') {
          setStep('confirm');
          setConfirmPin('');
          return;
        }

        if (pin !== newPin) {
          setConfirmPin('');
          setErrorMessage('새 PIN 번호가 일치하지 않아요.');
          return;
        }

        await onSubmit(newPin);
      } catch {
        setActivePin('');
      } finally {
        setIsStepSubmitting(false);
      }
    },
    [
      isStepSubmitting,
      newPin,
      onSubmit,
      onVerify,
      setActivePin,
      setConfirmPin,
      setErrorMessage,
      setNewPin,
      step,
    ],
  );

  useEffect(() => {
    if (activePin.length <= PIN_LENGTH || isBusy) {
      return;
    }

    const normalizedPin = activePin.slice(0, PIN_LENGTH);
    setActivePin(normalizedPin);

    const timeoutId = setTimeout(() => {
      submitFilledPin(normalizedPin).catch(() => undefined);
    }, 120);

    return () => clearTimeout(timeoutId);
  }, [activePin, isBusy, setActivePin, submitFilledPin]);

  const handlePressNumber = (value: string) => {
    if (!value || isBusy || activePin.length >= PIN_LENGTH) {
      return;
    }

    const nextPin = `${activePin}${value}`;
    setActivePin(nextPin);

    if (nextPin.length === PIN_LENGTH) {
      setTimeout(() => {
        void submitFilledPin(nextPin);
      }, 120);
    }
  };

  const handleBackspace = () => {
    if (isBusy || activePin.length === 0) {
      return;
    }

    setActivePin(activePin.slice(0, -1));
  };

  return (
    <Modal onRequestClose={resetAndClose} transparent visible={shouldRender}>
      <View className="flex-1 justify-end">
        <Animated.View
          className="absolute inset-0 bg-black/40"
          style={backdropStyle}
        >
          <Pressable className="flex-1" onPress={resetAndClose} />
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
              {stepCopy.title}
            </Text>
            <Text className="mt-3 text-center font-cafe text-base text-black/40">
              {stepCopy.description}
            </Text>

            <View className="mt-9 flex-row gap-5">
              {Array.from({ length: PIN_LENGTH }).map((_, index) => (
                <View
                  key={index}
                  className={`h-4 w-4 rounded-full ${
                    activePin.length > index ? 'bg-black' : 'bg-zinc-300'
                  }`}
                />
              ))}
            </View>

            {errorMessage ? (
              <Text className="mt-5 text-center font-cafe text-sm text-error">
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
                      disabled={isBusy}
                      onPress={
                        isBackspace
                          ? handleBackspace
                          : () => handlePressNumber(keyValue)
                      }
                    >
                      <Text className="font-cafe text-4xl text-black">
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

export default PinEditModal;

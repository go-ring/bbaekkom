import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';

import Button from '../Button';

const MAX_CHARACTER_NAME_LENGTH = 20;

function CharacterNameSetupModal({
  defaultName,
  errorMessage,
  isSaving,
  objectName,
  onClose,
  onSubmit,
  visible,
}: {
  defaultName?: string | null;
  errorMessage: string;
  isSaving: boolean;
  objectName?: string | null;
  onClose: () => void;
  onSubmit: (name: string) => void;
  visible: boolean;
}) {
  const [name, setName] = useState('');
  const [isTouched, setIsTouched] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setName(defaultName?.trim() ?? '');
    setIsTouched(false);
  }, [defaultName, visible]);

  const trimmedName = name.trim();
  const nameError = useMemo(() => {
    if (!isTouched) {
      return '';
    }

    if (!trimmedName) {
      return '캐릭터 이름을 입력해주세요.';
    }

    if (trimmedName.length > MAX_CHARACTER_NAME_LENGTH) {
      return '캐릭터 이름은 최대 20자까지 입력할 수 있어요.';
    }

    return '';
  }, [isTouched, trimmedName]);
  const isValid =
    trimmedName.length > 0 && trimmedName.length <= MAX_CHARACTER_NAME_LENGTH;

  const handleSubmit = () => {
    setIsTouched(true);

    if (!isValid || isSaving) {
      return;
    }

    onSubmit(trimmedName);
  };

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1 items-center justify-center bg-black/40 px-6"
      >
        <View className="w-full rounded-[32px] border border-black/5 bg-white p-6 shadow-2xl">
          <View className="mb-6 flex-row items-start justify-between">
            <View className="flex-1 pr-4">
              <Text className="font-cafe text-2xl text-black">
                친구 이름을 정해주세요
              </Text>
              <Text className="mt-2 font-cafeAir text-base leading-6 text-black/55">
                {objectName
                  ? `${objectName}에서 태어난 친구에게 이름을 지어주세요.`
                  : '새로 만난 사물 친구에게 이름을 지어주세요.'}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="이름 설정 닫기"
              accessibilityRole="button"
              className="h-10 w-10 items-center justify-center rounded-full bg-background-base"
              onPress={onClose}
            >
              <Text className="font-cafe text-xl text-black/40">×</Text>
            </Pressable>
          </View>

          <View className="rounded-3xl bg-background-base px-5 py-5">
            <TextInput
              accessibilityLabel="캐릭터 이름"
              caretHidden
              className="rounded-2xl border border-black/5 bg-white px-4 py-4 text-center font-cafe text-xl text-black"
              editable={!isSaving}
              maxLength={MAX_CHARACTER_NAME_LENGTH}
              onBlur={() => setIsTouched(true)}
              onChangeText={setName}
              placeholder="예: 맑음이"
              placeholderTextColor="#A1A1AA"
              returnKeyType="done"
              value={name}
            />
            <Text className="mt-2 text-right font-cafeAir text-xs text-black/40">
              {trimmedName.length}/{MAX_CHARACTER_NAME_LENGTH}
            </Text>
          </View>

          {nameError || errorMessage ? (
            <Text className="mt-4 text-center font-cafeAir text-sm text-error">
              {nameError || errorMessage}
            </Text>
          ) : null}

          <View className="mt-6">
            <Button
              disabled={!isValid || isSaving}
              label={isSaving ? '저장 중...' : '이름 정하기'}
              onPress={handleSubmit}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default CharacterNameSetupModal;

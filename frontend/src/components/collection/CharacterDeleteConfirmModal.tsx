import { Modal, Pressable, Text, View } from 'react-native';

function CharacterDeleteConfirmModal({
  characterName,
  errorMessage,
  isDeleting,
  onClose,
  onConfirm,
  visible,
}: {
  characterName?: string | null;
  errorMessage: string;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
  visible: boolean;
}) {
  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View className="flex-1 items-center justify-center bg-black/40 px-6">
        <Pressable className="absolute inset-0" onPress={onClose} />

        <View className="w-11/12 rounded-[32px] border border-black/5 bg-white p-8 shadow-sm">
          <Text className="text-center font-cafe text-2xl text-black">
            정말 삭제하시나요?
          </Text>
          <Text className="mt-3 text-center font-cafeAir text-base leading-6 text-black/55">
            {characterName ? `${characterName}의 ` : ''}캐릭터 정보, 대화 기록,
            리포트가 삭제되고 다시 되돌릴 수 없어요.
          </Text>

          {errorMessage ? (
            <View className="mt-5 rounded-2xl border border-error/10 bg-error/5 px-4 py-3">
              <Text className="text-center font-cafeAir text-sm text-error">
                {errorMessage}
              </Text>
            </View>
          ) : null}

          <View className="mt-8 gap-3">
            <Pressable
              accessibilityRole="button"
              className={`items-center rounded-2xl bg-error py-5 shadow-sm ${
                isDeleting ? 'opacity-50' : ''
              }`}
              disabled={isDeleting}
              onPress={onConfirm}
            >
              <Text className="font-cafe text-lg text-white">
                {isDeleting ? '삭제 중' : '삭제할게요'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              className="items-center rounded-2xl bg-background-base py-5"
              disabled={isDeleting}
              onPress={onClose}
            >
              <Text className="font-cafe text-lg text-black/60">
                아니요, 유지할게요
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default CharacterDeleteConfirmModal;

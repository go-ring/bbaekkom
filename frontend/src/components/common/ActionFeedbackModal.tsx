import { Modal, Pressable, Text, View } from 'react-native';

type ActionFeedbackModalProps = {
  visible: boolean;
  title: string;
  message: string;
  primaryLabel: string;
  secondaryLabel?: string;
  isPrimaryLoading?: boolean;
  primaryLoadingLabel?: string;
  tone?: 'error' | 'info';
  onClose: () => void;
  onPrimaryPress: () => void;
  onSecondaryPress?: () => void;
};

function ActionFeedbackModal({
  visible,
  title,
  message,
  primaryLabel,
  secondaryLabel,
  isPrimaryLoading = false,
  primaryLoadingLabel,
  tone = 'info',
  onClose,
  onPrimaryPress,
  onSecondaryPress,
}: ActionFeedbackModalProps) {
  const isError = tone === 'error';

  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <View className="flex-1 items-center justify-center bg-black/45 px-6">
        <Pressable className="absolute inset-0" onPress={onClose} />

        <View className="w-full rounded-[32px] border border-black/5 bg-white px-6 pb-6 pt-7 shadow-2xl">
          <View className="items-center">
            <View
              className={`h-16 w-16 items-center justify-center rounded-full ${
                isError ? 'bg-error/10' : 'bg-background-blue'
              }`}
            >
              <Text
                className={`font-extrabold text-3xl ${
                  isError ? 'text-error' : 'text-info'
                }`}
              >
                !
              </Text>
            </View>

            <Text className="mt-5 text-center font-cafe text-2xl text-black">
              {title}
            </Text>
            <Text className="mt-3 text-center font-cafeAir text-base leading-6 text-black/55">
              {message}
            </Text>
          </View>

          <View className="mt-7 gap-3">
            <Pressable
              accessibilityRole="button"
              className={`items-center rounded-2xl bg-primary py-5 ${
                isPrimaryLoading ? 'opacity-50' : ''
              }`}
              disabled={isPrimaryLoading}
              onPress={onPrimaryPress}
            >
              <Text className="font-cafe text-lg text-black">
                {isPrimaryLoading
                  ? primaryLoadingLabel ?? primaryLabel
                  : primaryLabel}
              </Text>
            </Pressable>

            {secondaryLabel && onSecondaryPress ? (
              <Pressable
                accessibilityRole="button"
                className="items-center rounded-2xl bg-background-base py-5"
                disabled={isPrimaryLoading}
                onPress={onSecondaryPress}
              >
                <Text className="font-cafe text-lg text-black/60">
                  {secondaryLabel}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default ActionFeedbackModal;

import { Image, Modal, Pressable, Text, View } from 'react-native';

const PHOTO_BUTTON_IMAGE = require('../assets/images/modal/image/photoButton.png');
const UPLOAD_BUTTON_IMAGE = require('../assets/images/modal/image/uploadButton.png');

type ImageUploadModalProps = {
  visible: boolean;
  onCameraPress: () => void;
  onClose: () => void;
  onUploadPress: () => void;
};

function ImageUploadModal({
  visible,
  onCameraPress,
  onClose,
  onUploadPress,
}: ImageUploadModalProps) {
  return (
    <Modal
      animationType="fade"
      onRequestClose={onClose}
      transparent
      visible={visible}
    >
      <Pressable
        accessibilityLabel="모달 닫기"
        accessibilityRole="button"
        className="flex-1 justify-center bg-black/45 px-7"
        onPress={onClose}
      >
        <Pressable className="relative rounded-[32px] border-[8px] border-primary bg-background-base px-7 pb-12 pt-16">
          <Pressable
            accessibilityLabel="닫기"
            accessibilityRole="button"
            className="absolute -right-5 -top-7 z-10 h-16 w-16 items-center justify-center rounded-full border-[6px] border-[#5C4124] bg-background-base"
            onPress={onClose}
          >
            <Text className="font-extrabold text-4xl leading-[42px] text-[#5C4124]">
              ×
            </Text>
          </Pressable>

          <View className="gap-8">
            <ModalActionButton
              accessibilityLabel="촬영하기"
              imageSource={PHOTO_BUTTON_IMAGE}
              onPress={onCameraPress}
            />
            <ModalActionButton
              accessibilityLabel="이미지 업로드"
              imageSource={UPLOAD_BUTTON_IMAGE}
              onPress={onUploadPress}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ModalActionButton({
  accessibilityLabel,
  imageSource,
  onPress,
}: {
  accessibilityLabel: string;
  imageSource: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      onPress={onPress}
    >
      {({ pressed }) => (
        <View className={pressed ? 'opacity-80' : 'opacity-100'}>
          <Image
            className="h-[116px] w-full"
            resizeMode="contain"
            source={imageSource}
          />
        </View>
      )}
    </Pressable>
  );
}

export default ImageUploadModal;

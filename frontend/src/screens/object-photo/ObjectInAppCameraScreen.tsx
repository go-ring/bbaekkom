import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { Asset } from 'react-native-image-picker';
import {
  Camera,
  type PhotoFile,
  Templates,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
} from 'react-native-vision-camera';

import Button from '../../components/Button';
import {
  hasSeenObjectCaptureGuide,
  markObjectCaptureGuideSeen,
} from '../../services/objectCaptureGuidePreference';

type ObjectInAppCameraScreenProps = {
  onBack: () => void;
  onCapture: (image: Asset) => Promise<void> | void;
  onUploadPress: () => void;
};

const GUIDE_STEPS = [
  {
    number: 'STEP 1',
    title: '사물 하나만',
    description: '친구가 될 물건만 화면에 남겨주세요.',
  },
  {
    number: 'STEP 2',
    title: '배경은 단순하게',
    description: '책상이나 바닥처럼 무늬가 적은 곳이 좋아요.',
  },
  {
    number: 'STEP 3',
    title: '원 안에 크게',
    description: '물건이 잘리지 않게 가운데에 맞춰주세요.',
  },
] as const;

function ObjectInAppCameraScreen({
  onBack,
  onCapture,
  onUploadPress,
}: ObjectInAppCameraScreenProps) {
  const cameraRef = useRef<Camera>(null);
  const [guideStep, setGuideStep] = useState<number | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const device = useCameraDevice('back');
  const format = useCameraFormat(device, Templates.FrameProcessing);
  const { hasPermission, requestPermission } = useCameraPermission();
  const isGuideVisible = guideStep !== null;

  useEffect(() => {
    let isMounted = true;

    async function openFirstGuideIfNeeded() {
      try {
        const hasSeenGuide = await hasSeenObjectCaptureGuide();

        if (isMounted && !hasSeenGuide) {
          setGuideStep(0);
        }
      } catch (error) {
        console.warn('[사물 촬영] 촬영 가이드 확인 여부 조회 실패', error);
      }
    }

    openFirstGuideIfNeeded();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleRequestPermission() {
    const granted = await requestPermission();

    if (!granted) {
      Alert.alert(
        '카메라 권한이 필요해요',
        '사물 사진을 찍으려면 카메라 권한을 허용해 주세요.',
      );
    }
  }

  async function handleCapturePress() {
    if (!cameraRef.current || isCapturing || !isCameraReady) {
      return;
    }

    setIsCapturing(true);

    try {
      const photo = await cameraRef.current.takeSnapshot({
        quality: 90,
      });

      await onCapture(toImageAsset(photo));
    } catch (error) {
      console.warn('[사물 촬영] 사진 촬영 실패', error);
      Alert.alert('사진 촬영 실패', '사진을 찍지 못했어요. 다시 시도해 주세요.');
    } finally {
      setIsCapturing(false);
    }
  }

  async function handleGuideNextPress() {
    if (guideStep === null) {
      return;
    }

    if (guideStep >= GUIDE_STEPS.length - 1) {
      try {
        await markObjectCaptureGuideSeen();
      } catch (error) {
        console.warn('[사물 촬영] 촬영 가이드 확인 여부 저장 실패', error);
      }

      setGuideStep(null);
      return;
    }

    setGuideStep((step) => (step === null ? null : step + 1));
  }

  if (!hasPermission) {
    return (
      <View className="flex-1 bg-background-base px-5">
        <CameraHeader onBack={onBack} />
        <View className="flex-1 items-center justify-center">
          <Text className="text-center font-extrabold text-3xl leading-10 text-black">
            카메라 권한을 허용해 주세요
          </Text>
          <Text className="mt-3 text-center font-bold text-base leading-7 text-black/55">
            사물 친구를 만들 사진을 찍으려면 권한이 필요해요.
          </Text>
          <View className="mt-8 w-full">
            <Button label="권한 허용하기" onPress={handleRequestPermission} />
          </View>
        </View>
      </View>
    );
  }

  if (!device) {
    return (
      <View className="flex-1 bg-background-base px-5">
        <CameraHeader onBack={onBack} />
        <View className="flex-1 items-center justify-center">
          <Text className="text-center font-extrabold text-2xl leading-9 text-black">
            사용할 수 있는 카메라를 찾지 못했어요
          </Text>
          <Text className="mt-3 text-center font-bold text-base leading-7 text-black/55">
            앨범에서 사진을 골라 사물 친구를 만들 수 있어요.
          </Text>
          <View className="mt-8 w-full">
            <Button label="앨범에서 고르기" onPress={onUploadPress} />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-black">
      <Camera
        ref={cameraRef}
        device={device}
        enableZoomGesture
        format={format}
        isActive
        onError={(error) => {
          console.warn('[사물 촬영] 카메라 세션 오류', error);
        }}
        onInitialized={() => setIsCameraReady(true)}
        preview
        resizeMode="cover"
        style={StyleSheet.absoluteFill}
      />

      {isGuideVisible ? (
        <View pointerEvents="none" style={styles.guideDimOverlay} />
      ) : null}

      <View className="flex-1">
        <CameraHeader
          showGuideButton={!isGuideVisible}
          onBack={onBack}
          onGuidePress={() => setGuideStep(0)}
        />

        {isGuideVisible ? (
          <FullscreenGuideStep
            currentStep={guideStep}
            onStepChange={setGuideStep}
            onNextPress={handleGuideNextPress}
            onUploadPress={onUploadPress}
          />
        ) : (
          <>
            <CameraAimGuide />
            <CameraControls
              isCapturing={isCapturing || !isCameraReady}
              onCapturePress={handleCapturePress}
              onUploadPress={onUploadPress}
            />
          </>
        )}
      </View>
    </View>
  );
}

function FullscreenGuideStep({
  currentStep,
  onStepChange,
  onNextPress,
  onUploadPress,
}: {
  currentStep: number;
  onStepChange: (step: number) => void;
  onNextPress: () => void;
  onUploadPress: () => void;
}) {
  const scrollViewRef = useRef<ScrollView | null>(null);
  const { width } = useWindowDimensions();
  const pageWidth = width;
  const isLastStep = currentStep === GUIDE_STEPS.length - 1;

  function handleScrollEnd(
    event: NativeSyntheticEvent<NativeScrollEvent>,
  ) {
    const nextStep = Math.round(event.nativeEvent.contentOffset.x / pageWidth);
    onStepChange(Math.min(GUIDE_STEPS.length - 1, Math.max(0, nextStep)));
  }

  function handleNextPress() {
    if (!isLastStep) {
      scrollViewRef.current?.scrollTo({
        animated: true,
        x: (currentStep + 1) * pageWidth,
      });
    }

    onNextPress();
  }

  return (
    <View className="flex-1 pb-6">
      <View className="flex-row justify-center gap-2">
        {GUIDE_STEPS.map((guideStep, index) => (
          <View
            key={guideStep.number}
            className={`h-2 rounded-full ${
              index === currentStep ? 'w-7 bg-primary' : 'w-2 bg-white/40'
            }`}
          />
        ))}
      </View>

      <ScrollView
        ref={scrollViewRef}
        horizontal
        onMomentumScrollEnd={handleScrollEnd}
        pagingEnabled
        scrollEventThrottle={16}
        showsHorizontalScrollIndicator={false}
        className="flex-1"
      >
        {GUIDE_STEPS.map((guideStep, index) => (
          <View key={guideStep.number} className="px-5" style={{ width: pageWidth }}>
            <View className="mt-6 items-center">
              <View className="rounded-3xl bg-black/65 px-5 py-4">
                <Text className="text-center font-extrabold text-xs text-white/55">
                  {guideStep.number}
                </Text>
                <Text className="mt-2 text-center font-extrabold text-3xl leading-10 text-white">
                  {guideStep.title}
                </Text>
                <Text className="mt-3 text-center font-bold text-base leading-7 text-white/80">
                  {guideStep.description}
                </Text>
              </View>
            </View>

            <View className="flex-1 items-center justify-center">
              <GuideFocusCircle currentStep={index} />
            </View>
          </View>
        ))}
      </ScrollView>

      <View className="mx-5 rounded-3xl bg-white px-5 pb-5 pt-4">
        <Text className="text-center font-bold text-sm leading-6 text-black/55">
          이미 찍어둔 사진은 앨범에서 고를 수 있어요.
        </Text>
        <View className="mt-4 flex-row gap-3">
          <Pressable
            accessibilityRole="button"
            className="flex-1 items-center justify-center rounded-full bg-background-base px-4 py-4"
            onPress={onUploadPress}
          >
            <Text className="font-extrabold text-sm text-black">
              앨범에서 고르기
            </Text>
          </Pressable>
          <View className="flex-1">
            <Button
              label={isLastStep ? '확인' : '다음'}
              onPress={handleNextPress}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function GuideFocusCircle({ currentStep }: { currentStep: number }) {
  if (currentStep === 0) {
    return (
      <View className="h-72 w-72 items-center justify-center rounded-full border-4 border-primary bg-black/10">
        <View className="h-56 w-56 items-center justify-center rounded-full bg-white/10">
          <Text className="text-center font-extrabold text-base text-white">
            하나만
          </Text>
        </View>
      </View>
    );
  }

  if (currentStep === 1) {
    return (
      <View className="h-72 w-72 items-center justify-center rounded-full border-4 border-white/55 bg-black/25">
        <View className="absolute -left-8 -top-6 h-16 w-16 rounded-full bg-black/35" />
        <View className="absolute -right-7 bottom-6 h-20 w-20 rounded-full bg-black/35" />
        <View className="h-56 w-56 items-center justify-center rounded-full border-2 border-primary bg-white/10">
          <Text className="text-center font-extrabold text-base text-white">
            배경 정리
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View className="h-80 w-80 items-center justify-center rounded-full border-4 border-primary bg-white/10">
      <View className="h-64 w-64 rounded-full border border-white/45" />
      <View className="absolute h-3 w-3 rounded-full bg-primary" />
      <Text className="absolute bottom-16 text-center font-extrabold text-base text-white">
        크게 맞추기
      </Text>
    </View>
  );
}

function CameraAimGuide() {
  return (
    <View className="flex-1 px-5">
      <View className="flex-1 items-center justify-center">
        <View className="h-72 w-72 items-center justify-center rounded-full border-4 border-primary bg-white/10">
          <View className="h-60 w-60 rounded-full border border-white/40" />
          <View className="absolute h-3 w-3 rounded-full bg-primary" />
        </View>
      </View>
    </View>
  );
}

function CameraControls({
  isCapturing,
  onCapturePress,
  onUploadPress,
}: {
  isCapturing: boolean;
  onCapturePress: () => void;
  onUploadPress: () => void;
}) {
  return (
    <View className="px-5 pb-6">
      <View className="rounded-3xl bg-black/65 px-5 pb-5 pt-4">
        <Text className="text-center font-bold text-sm leading-6 text-white/75">
          원 안에 맞추고 촬영해 주세요.
        </Text>
        <View className="mt-4 flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            className="h-16 w-16 items-center justify-center rounded-full bg-white/20"
            onPress={onUploadPress}
          >
            <Text className="font-extrabold text-xs text-white">앨범</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: isCapturing }}
            className={`h-20 w-20 items-center justify-center rounded-full border-4 border-white ${
              isCapturing ? 'bg-zinc-300' : 'bg-primary'
            }`}
            disabled={isCapturing}
            onPress={onCapturePress}
          >
            <View className="h-14 w-14 rounded-full bg-white" />
          </Pressable>

          <View className="h-16 w-16" />
        </View>
      </View>
    </View>
  );
}

function CameraHeader({
  showGuideButton,
  onBack,
  onGuidePress,
}: {
  showGuideButton?: boolean;
  onBack: () => void;
  onGuidePress?: () => void;
}) {
  return (
    <View className="px-5 pb-4 pt-5">
      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityLabel="뒤로 가기"
          accessibilityRole="button"
          className="h-12 w-12 items-center justify-center rounded-full bg-black/55"
          hitSlop={12}
          onPress={onBack}
        >
          <Text className="font-light text-4xl leading-10 text-white">‹</Text>
        </Pressable>
        <View className="rounded-full bg-black/55 px-5 py-3">
          <Text className="font-extrabold text-base text-white">
            사물 촬영
          </Text>
        </View>
        {showGuideButton ? (
          <Pressable
            accessibilityLabel="촬영 가이드 보기"
            accessibilityRole="button"
            className="h-12 w-12 items-center justify-center rounded-full bg-black/55"
            hitSlop={12}
            onPress={onGuidePress}
          >
            <Text className="font-extrabold text-lg text-white">?</Text>
          </Pressable>
        ) : (
          <View className="h-12 w-12" />
        )}
      </View>
    </View>
  );
}

function toImageAsset(photo: PhotoFile): Asset {
  const fileName = `object-photo-${Date.now()}.jpg`;
  const uri = photo.path.startsWith('file://')
    ? photo.path
    : `file://${photo.path}`;

  return {
    fileName,
    height: photo.height,
    type: 'image/jpeg',
    uri,
    width: photo.width,
  };
}

const styles = StyleSheet.create({
  guideDimOverlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
});

export default ObjectInAppCameraScreen;

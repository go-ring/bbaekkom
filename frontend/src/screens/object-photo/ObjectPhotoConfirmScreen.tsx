import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Keyboard,
  Image,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import axios from 'axios';

import { createCharacter } from '../../api/character/createCharacter';
import { getCharacterCreationLimit } from '../../api/character/getCharacterCreationLimit';
import { createObjectCandidate } from '../../api/character/createObjectCandidate';
import { updateCharacterName } from '../../api/character/updateCharacterName';
import type { ApiResponse } from '../../api/api';
import CompositedCharacterArtwork from '../../components/character/CompositedCharacterArtwork';
import ActionFeedbackModal from '../../components/common/ActionFeedbackModal';
import DetailHeader from '../../components/common/DetailHeader';
import { useSelectedProfile } from '../../hooks/profile/useSelectedProfile';
import { useObjectPhotoStore } from '../../store/useObjectPhotoStore';
import type {
  CharacterCreationLimit,
  CharacterPage,
  CreateCharacterResult,
  ObjectCandidate,
} from '../../types/character';
import type { ScreenName } from '../../types/navigation';
import CharacterCreationLoadingScreen from './CharacterCreationLoadingScreen';

const MAX_CHARACTER_NAME_LENGTH = 20;

const HARD_SHADOW_OFFSET = {
  backgroundColor: 'rgba(0, 0, 0, 0.25)',
  transform: [{ translateY: 4 }],
};

type ObjectPhotoConfirmScreenProps = {
  navigate: (screen: ScreenName) => void;
  onBack: () => void;
};

function ObjectPhotoConfirmScreen({
  navigate,
  onBack,
}: ObjectPhotoConfirmScreenProps) {
  const [characterName, setCharacterName] = useState('');
  const [creationErrorMessage, setCreationErrorMessage] = useState('');
  const [isCreationErrorModalVisible, setIsCreationErrorModalVisible] =
    useState(false);
  const [creationLimitForModal, setCreationLimitForModal] =
    useState<CharacterCreationLimit | null>(null);
  const [isCreationLimitModalVisible, setIsCreationLimitModalVisible] =
    useState(false);
  const [isCheckingCreationLimit, setIsCheckingCreationLimit] = useState(false);
  const [isCreationLoadingVisible, setIsCreationLoadingVisible] =
    useState(false);
  const requestedImageKeyRef = useRef<string | null>(null);
  const queryClient = useQueryClient();
  const candidate = useObjectPhotoStore((state) => state.candidate);
  const createdCharacter = useObjectPhotoStore(
    (state) => state.createdCharacter,
  );
  const selectedImage = useObjectPhotoStore((state) => state.selectedImage);
  const setCandidate = useObjectPhotoStore((state) => state.setCandidate);
  const setCreatedCharacter = useObjectPhotoStore(
    (state) => state.setCreatedCharacter,
  );
  const clearSelectedImage = useObjectPhotoStore(
    (state) => state.clearSelectedImage,
  );
  const { selectedProfileId } = useSelectedProfile();

  const candidateMutation = useMutation({
    mutationFn: () => {
      if (!selectedProfileId) {
        throw new Error('선택된 프로필이 없습니다.');
      }
      if (!selectedImage?.uri) {
        throw new Error('선택된 이미지가 없습니다.');
      }

      return createObjectCandidate({
        profileId: selectedProfileId,
        image: {
          uri: selectedImage.uri,
          fileName: selectedImage.fileName,
          type: selectedImage.type,
        },
      });
    },
    onError: (error) => {
      setCandidate(null);
      Alert.alert(
        '이미지 확인 실패',
        getApiErrorMessage(
          error,
          '이미지를 확인하지 못했습니다. 다시 시도해 주세요.',
        ),
      );
    },
    onSuccess: (data) => {
      setCandidate(data.candidate);
      setCreatedCharacter(null);
      setCharacterName('');
    },
  });

  const characterMutation = useMutation({
    mutationFn: () => {
      if (!selectedProfileId) {
        throw new Error('선택된 프로필이 없습니다.');
      }
      if (!candidate?.candidateId) {
        throw new Error('확정할 객체 후보가 없습니다.');
      }

      return createCharacter({
        profileId: selectedProfileId,
        candidateId: candidate.candidateId,
      });
    },
    onError: (error) => {
      setIsCreationLoadingVisible(false);
      setCreationErrorMessage(
        getCharacterCreationErrorMessage(
          error,
          '캐릭터를 생성하지 못했습니다. 다시 시도해 주세요.',
        ),
      );
      setIsCreationErrorModalVisible(true);
    },
    onSuccess: (character) => {
      setCreatedCharacter(character);
      queryClient.setQueryData<CharacterPage>(
        ['characters', selectedProfileId],
        (previous) => {
          if (!previous) {
            return previous;
          }

          const nextCharacter = {
            characterId: character.characterId,
            characterImageUrl: character.characterImageUrl ?? null,
            characterName: character.characterName,
            objectName: character.objectName,
            thumbnailImageUrl: character.thumbnailImageUrl,
          };
          const content = previous.content.filter(
            (item) => item.characterId !== character.characterId,
          );

          return {
            ...previous,
            content: [nextCharacter, ...content],
            totalElements:
              content.length === previous.content.length
                ? previous.totalElements + 1
                : previous.totalElements,
          };
        },
      );
      queryClient.invalidateQueries({
        queryKey: ['recentCharacter', selectedProfileId],
      });
      queryClient.invalidateQueries({
        queryKey: ['characters', selectedProfileId],
      });
      queryClient.invalidateQueries({
        queryKey: ['characterCreationLimit', selectedProfileId],
      });
    },
  });

  const nameMutation = useMutation({
    mutationFn: () => {
      const trimmedName = characterName.trim();

      if (!selectedProfileId) {
        throw new Error('선택된 프로필이 없습니다.');
      }
      if (!createdCharacter) {
        throw new Error('이름을 설정할 캐릭터가 없습니다.');
      }
      if (!trimmedName) {
        throw new Error('캐릭터 이름을 입력해 주세요.');
      }
      if (trimmedName.length > MAX_CHARACTER_NAME_LENGTH) {
        throw new Error('캐릭터 이름은 최대 20자까지 입력할 수 있어요.');
      }

      return updateCharacterName({
        profileId: selectedProfileId,
        characterId: createdCharacter.characterId,
        characterName: trimmedName,
      });
    },
    onError: (error) => {
      Alert.alert(
        '이름 설정 실패',
        getApiErrorMessage(
          error,
          '캐릭터 이름을 저장하지 못했습니다. 다시 시도해 주세요.',
        ),
      );
    },
    onSuccess: (data) => {
      if (createdCharacter) {
        setCreatedCharacter({
          ...createdCharacter,
          characterName: data.characterName,
        });
      }
      queryClient.invalidateQueries({
        queryKey: ['recentCharacter', selectedProfileId],
      });
      queryClient.invalidateQueries({
        queryKey: ['characters', selectedProfileId],
      });
      queryClient.invalidateQueries({
        queryKey: [
          'character',
          selectedProfileId,
          createdCharacter?.characterId,
        ],
      });
      clearSelectedImage();
      navigate('Home');
    },
  });

  const requestCandidate = candidateMutation.mutate;

  useEffect(() => {
    if (!selectedProfileId || !selectedImage?.uri) {
      return;
    }

    const imageKey = `${selectedProfileId}:${selectedImage.uri}`;
    if (requestedImageKeyRef.current === imageKey) {
      return;
    }

    requestedImageKeyRef.current = imageKey;
    requestCandidate();
  }, [requestCandidate, selectedImage?.uri, selectedProfileId]);

  const isCheckingCandidate = candidateMutation.isPending;
  const isCreatingCharacter = characterMutation.isPending;
  const isSavingName = nameMutation.isPending;
  const isBusy =
    isCheckingCandidate ||
    isCheckingCreationLimit ||
    isCreatingCharacter ||
    isSavingName;
  const displayImageUri = selectedImage?.uri ?? candidate?.previewImageUrl;
  const hasCandidate = Boolean(candidate);
  const hasCreatedCharacter = Boolean(createdCharacter);
  const trimmedName = characterName.trim();
  const canSaveName =
    hasCreatedCharacter &&
    trimmedName.length > 0 &&
    trimmedName.length <= MAX_CHARACTER_NAME_LENGTH &&
    !isBusy;

  async function handleConfirmPress() {
    if (!candidate || !selectedProfileId || isBusy) {
      return;
    }

    setCreationErrorMessage('');
    setIsCreationErrorModalVisible(false);
    setIsCheckingCreationLimit(true);

    try {
      const creationLimit = await queryClient.fetchQuery({
        queryKey: ['characterCreationLimit', selectedProfileId],
        queryFn: () =>
          getCharacterCreationLimit({ profileId: selectedProfileId }),
        staleTime: 0,
      });

      setCreationLimitForModal(creationLimit);
      setIsCreationLimitModalVisible(true);
    } catch (error) {
      setCreationErrorMessage(
        getApiErrorMessage(
          error,
          '캐릭터 생성 가능 횟수를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.',
        ),
      );
      setIsCreationErrorModalVisible(true);
    } finally {
      setIsCheckingCreationLimit(false);
    }
  }

  function handleCreateAfterLimitConfirm() {
    if (
      !creationLimitForModal?.canCreate ||
      creationLimitForModal.remainingCount <= 0
    ) {
      setIsCreationLimitModalVisible(false);
      clearSelectedImage();
      navigate('Home');
      return;
    }

    setIsCreationLimitModalVisible(false);
    setIsCreationLoadingVisible(true);
    characterMutation.mutate();
  }

  function handleCancelCreationAfterLimitCheck() {
    setIsCreationLimitModalVisible(false);
    clearSelectedImage();
    navigate('Home');
  }

  function handleBackPress() {
    clearSelectedImage();
    onBack();
  }

  function handleLoadingBackPress() {
    clearSelectedImage();
    navigate('Home');
  }

  function handleRetakePress() {
    setCreationErrorMessage('');
    setIsCreationErrorModalVisible(false);
    clearSelectedImage();
    navigate('ObjectInAppCamera');
  }

  function handleCloseCreationErrorModal() {
    setIsCreationErrorModalVisible(false);
  }

  if (isCreationLoadingVisible) {
    return (
      <CharacterCreationLoadingScreen
        imageUri={displayImageUri}
        isComplete={!isCreatingCharacter && hasCreatedCharacter}
        onBack={handleLoadingBackPress}
        onCompleteAnimationEnd={() => setIsCreationLoadingVisible(false)}
      />
    );
  }

  if (createdCharacter) {
    return (
      <CharacterCreationResultView
        canSaveName={canSaveName}
        character={createdCharacter}
        characterName={characterName}
        isSavingName={isSavingName}
        onBack={handleBackPress}
        onChangeName={setCharacterName}
        onSaveName={() => nameMutation.mutate()}
        trimmedNameLength={trimmedName.length}
      />
    );
  }

  return (
    <View className="flex-1 bg-background-base">
      <DetailHeader title="캐릭터 생성" onBack={handleBackPress} />

      <View className="flex-1 bg-background-base px-6 pb-9 pt-10">
        <View className="flex-1">
          <View className="relative flex-1">
            <View
              className="absolute inset-0 rounded-[28px]"
              style={HARD_SHADOW_OFFSET}
            />
            <View className="flex-1 overflow-hidden rounded-[28px] bg-white p-3">
              <ObjectCandidatePreview
                candidate={selectedImage?.uri ? candidate : null}
                imageUri={displayImageUri}
                isCheckingCandidate={isCheckingCandidate}
              />
            </View>
          </View>
        </View>

        <View className="relative mt-8">
          <View
            className="absolute inset-0 rounded-2xl"
            style={HARD_SHADOW_OFFSET}
          />
          <View className="rounded-2xl bg-white px-7 pb-8 pt-9">
            <Text className="text-center text-lg font-extrabold text-black">
              {getStatusText({
                hasCandidate,
                hasCreatedCharacter,
                isCheckingCandidate,
                isCreatingCharacter,
                isSavingName,
              })}
            </Text>
            {!createdCharacter && hasCandidate ? (
              <Text className="mt-3 text-center text-sm font-bold leading-6 text-black/45">
                표시된 영역이 맞으면 바로 새 친구를 만들 수 있어요.
              </Text>
            ) : null}

            <View className="mt-8 w-full items-stretch gap-4">
              {hasCandidate ? (
                <ConfirmActionButton
                  disabled={isBusy}
                  label={
                    isCreatingCharacter
                      ? '캐릭터 생성 중...'
                      : '이 사물로 만들기'
                  }
                  onPress={handleConfirmPress}
                  variant="primary"
                />
              ) : (
                <ConfirmActionButton
                  disabled={isBusy}
                  label={isCheckingCandidate ? '확인 중...' : '홈으로'}
                  onPress={handleBackPress}
                  variant="primary"
                />
              )}
              <ConfirmActionButton
                disabled={isBusy}
                label="다시 촬영하기"
                onPress={handleRetakePress}
                variant="secondary"
              />
            </View>
          </View>
        </View>
      </View>

      <ActionFeedbackModal
        isPrimaryLoading={isCreatingCharacter}
        message={creationErrorMessage || '잠시 후 다시 시도해 주세요.'}
        onClose={handleCloseCreationErrorModal}
        onPrimaryPress={handleConfirmPress}
        onSecondaryPress={handleRetakePress}
        primaryLabel="다시 만들기"
        primaryLoadingLabel="다시 만드는 중"
        secondaryLabel="다시 촬영하기"
        title="새 친구를 만들지 못했어요"
        tone="error"
        visible={isCreationErrorModalVisible}
      />
      <ActionFeedbackModal
        message={getCreationLimitModalMessage(creationLimitForModal)}
        onClose={handleCancelCreationAfterLimitCheck}
        onPrimaryPress={handleCreateAfterLimitConfirm}
        onSecondaryPress={
          creationLimitForModal?.canCreate ? handleRetakePress : undefined
        }
        primaryLabel={
          creationLimitForModal?.canCreate ? '캐릭터 만들기' : '홈으로 돌아가기'
        }
        secondaryLabel={
          creationLimitForModal?.canCreate ? '다시 촬영하기' : undefined
        }
        title={
          creationLimitForModal?.canCreate
            ? '캐릭터를 만들까요?'
            : '오늘은 더 만들 수 없어요'
        }
        tone={creationLimitForModal?.canCreate ? 'info' : 'error'}
        visible={isCreationLimitModalVisible}
      />
    </View>
  );
}

function CharacterCreationResultView({
  canSaveName,
  character,
  characterName,
  isSavingName,
  onBack,
  onChangeName,
  onSaveName,
  trimmedNameLength,
}: {
  canSaveName: boolean;
  character: CreateCharacterResult;
  characterName: string;
  isSavingName: boolean;
  onBack: () => void;
  onChangeName: (name: string) => void;
  onSaveName: () => void;
  trimmedNameLength: number;
}) {
  const scrollViewRef = useRef<ScrollView>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollToNameInput = useCallback(() => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 120);
  }, []);

  useEffect(() => {
    const showSubscription = Keyboard.addListener(
      'keyboardDidShow',
      (event) => {
        setKeyboardHeight(event.endCoordinates.height);
        scrollToNameInput();
      },
    );
    const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [scrollToNameInput]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      className="flex-1 bg-background-base"
      keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
    >
      <DetailHeader title="새 친구 완성" onBack={onBack} />

      <ScrollView
        ref={scrollViewRef}
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: 80 + keyboardHeight,
          paddingHorizontal: 24,
          paddingTop: 28,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="items-center">
          <View className="rounded-full bg-primary/30 px-5 py-2">
            <Text className="text-sm font-extrabold text-black/70">
              새 친구가 깨어났어요
            </Text>
          </View>

          <Text className="mt-5 text-center text-[28px] font-extrabold leading-9 text-black">
            이제 이름을 불러줄 차례예요
          </Text>
          <Text className="mt-3 text-center text-sm font-bold leading-6 text-black/45">
            사진 속 사물이 아이와 대화할 수 있는 캐릭터가 되었어요.
          </Text>
        </View>

        <View className="relative mt-8">
          <View
            className="absolute inset-0 rounded-[32px]"
            style={HARD_SHADOW_OFFSET}
          />
          <View className="overflow-hidden rounded-[32px] bg-white px-5 pb-5 pt-8">
            <View className="items-center">
              <View className="absolute top-8 h-64 w-64 rounded-full bg-primary/20" />
              <View className="absolute top-16 h-44 w-44 rounded-full bg-[#CFF8FF]" />
              <CompositedCharacterArtwork
                baseImageUrl={
                  character.baseImage?.imageUrl ?? character.characterImageUrl
                }
                faceAssets={character.faceAssets}
                facePosition={character.facePosition}
                size={286}
              />
            </View>

            <View className="mt-5 flex-row flex-wrap justify-center gap-2">
              <CharacterResultChip
                label={character.objectName ?? '새 사물'}
                prefix="기반"
              />
              <CharacterResultChip
                label={
                  character.personality.personalityDisplayName ??
                  character.personality.personalityName
                }
                prefix="성격"
              />
            </View>
            <Text className="mt-4 text-center text-sm font-bold leading-6 text-black/45">
              {character.speakingStyle}
            </Text>
          </View>
        </View>

        <View className="mt-7 rounded-[28px] bg-white px-6 py-6">
          <Text className="text-center text-lg font-extrabold text-black">
            이 친구를 뭐라고 부를까요?
          </Text>
          <TextInput
            accessibilityLabel="캐릭터 이름"
            className="mt-5 rounded-2xl border-2 border-primary bg-background-base px-4 py-4 text-center text-xl font-extrabold text-black"
            editable={!isSavingName}
            maxLength={MAX_CHARACTER_NAME_LENGTH}
            onChangeText={onChangeName}
            onFocus={scrollToNameInput}
            placeholder="이름을 지어주세요"
            placeholderTextColor="rgba(0,0,0,0.35)"
            returnKeyType="done"
            value={characterName}
          />
          <Text className="mt-2 text-right text-xs font-bold text-black/35">
            {trimmedNameLength}/{MAX_CHARACTER_NAME_LENGTH}
          </Text>

          <View className="mt-6">
            <ConfirmActionButton
              disabled={!canSaveName}
              label={isSavingName ? '이름 저장 중...' : '이름 정하고 만나기'}
              onPress={onSaveName}
              variant="primary"
            />
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function CharacterResultChip({
  label,
  prefix,
}: {
  label: string;
  prefix: string;
}) {
  return (
    <View className="rounded-full bg-background-base px-4 py-2">
      <Text className="text-sm font-extrabold text-black/65">
        {prefix} · {label}
      </Text>
    </View>
  );
}

function ConfirmActionButton({
  disabled = false,
  label,
  onPress,
  variant,
}: {
  disabled?: boolean;
  label: string;
  onPress: () => void;
  variant: 'primary' | 'secondary';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      className="w-full self-stretch"
      disabled={disabled}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          className={`h-14 w-full items-center justify-center rounded-2xl ${
            variant === 'primary'
              ? pressed || disabled
                ? 'bg-button-yellowPressed'
                : 'bg-primary'
              : pressed || disabled
                ? 'border-2 border-zinc-300 bg-zinc-100'
                : 'border-2 border-zinc-300 bg-white'
          }`}
        >
          <Text
            className={`text-lg font-extrabold ${
              variant === 'primary' ? 'text-black' : 'text-black/65'
            }`}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function ObjectCandidatePreview({
  candidate,
  imageUri,
  isCheckingCandidate,
}: {
  candidate: ObjectCandidate | null;
  imageUri?: string | null;
  isCheckingCandidate: boolean;
}) {
  const [previewLayout, setPreviewLayout] = useState({
    height: 0,
    width: 0,
  });
  const overlayBox = getObjectCandidateOverlayBox(candidate, previewLayout);

  function handleLayout(event: LayoutChangeEvent) {
    const { height, width } = event.nativeEvent.layout;
    setPreviewLayout({ height, width });
  }

  if (!imageUri) {
    return (
      <View className="h-full w-full items-center justify-center rounded-3xl bg-white">
        <Text className="text-lg font-bold text-black/50">
          선택된 사진이 없어요
        </Text>
      </View>
    );
  }

  return (
    <View
      className="relative h-full w-full overflow-hidden rounded-3xl bg-black"
      onLayout={handleLayout}
    >
      <Image
        accessibilityRole="image"
        className="h-full w-full"
        resizeMode="contain"
        source={{ uri: imageUri }}
      />

      {overlayBox ? (
        <>
          <View
            className="absolute bg-black/55"
            style={{
              height: overlayBox.top,
              left: 0,
              right: 0,
              top: 0,
            }}
          />
          <View
            className="absolute bg-black/55"
            style={{
              bottom: 0,
              left: 0,
              right: 0,
              top: overlayBox.top + overlayBox.height,
            }}
          />
          <View
            className="absolute bg-black/55"
            style={{
              height: overlayBox.height,
              left: 0,
              top: overlayBox.top,
              width: overlayBox.left,
            }}
          />
          <View
            className="absolute bg-black/55"
            style={{
              height: overlayBox.height,
              left: overlayBox.left + overlayBox.width,
              right: 0,
              top: overlayBox.top,
            }}
          />
          <View
            className="absolute rounded-2xl border-4 border-primary"
            style={{
              height: overlayBox.height,
              left: overlayBox.left,
              top: overlayBox.top,
              width: overlayBox.width,
            }}
          >
            <View className="absolute -left-1 -top-1 h-7 w-7 rounded-tl-2xl border-l-4 border-t-4 border-white" />
            <View className="absolute -right-1 -top-1 h-7 w-7 rounded-tr-2xl border-r-4 border-t-4 border-white" />
            <View className="absolute -bottom-1 -left-1 h-7 w-7 rounded-bl-2xl border-b-4 border-l-4 border-white" />
            <View className="absolute -bottom-1 -right-1 h-7 w-7 rounded-br-2xl border-b-4 border-r-4 border-white" />
          </View>
          <View
            className="absolute rounded-full bg-primary px-4 py-2"
            style={{
              left: Math.max(16, overlayBox.left),
              top: Math.max(16, overlayBox.top - 48),
            }}
          >
            <Text className="text-sm font-extrabold text-black">
              여기를 찾았어요
            </Text>
          </View>
        </>
      ) : (
        <View className="absolute inset-0 items-center justify-center bg-black/35 px-8">
          <View className="rounded-3xl bg-white px-6 py-5">
            <Text className="text-center text-base font-extrabold text-black">
              {isCheckingCandidate
                ? '사진 속 사물을 찾고 있어요'
                : '표시할 사물 영역이 없어요'}
            </Text>
            {isCheckingCandidate ? <LoadingDots /> : null}
          </View>
        </View>
      )}
    </View>
  );
}

function LoadingDots() {
  const dotOpacitiesRef = useRef([
    new Animated.Value(0.35),
    new Animated.Value(0.35),
    new Animated.Value(0.35),
  ]);
  const dotOpacities = dotOpacitiesRef.current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.stagger(
        180,
        dotOpacities.map((opacity) =>
          Animated.sequence([
            Animated.timing(opacity, {
              duration: 280,
              toValue: 1,
              useNativeDriver: true,
            }),
            Animated.timing(opacity, {
              duration: 280,
              toValue: 0.35,
              useNativeDriver: true,
            }),
          ]),
        ),
      ),
    );

    animation.start();

    return () => animation.stop();
  }, [dotOpacities]);

  return (
    <View className="mt-4 flex-row justify-center gap-2">
      {dotOpacities.map((opacity, index) => (
        <Animated.View
          key={index}
          className="h-2 w-2 rounded-full bg-primary"
          style={{ opacity }}
        />
      ))}
    </View>
  );
}

function getObjectCandidateOverlayBox(
  candidate: ObjectCandidate | null,
  layout: { height: number; width: number },
) {
  if (!candidate || layout.width <= 0 || layout.height <= 0) {
    return null;
  }

  const imageWidth = candidate.originalImageWidth || candidate.imageWidth;
  const imageHeight = candidate.originalImageHeight || candidate.imageHeight;
  const box = candidate.originalBoundingBox ?? candidate.boundingBox;

  if (
    imageWidth <= 0 ||
    imageHeight <= 0 ||
    box.width <= 0 ||
    box.height <= 0
  ) {
    return null;
  }

  const imageAspectRatio = imageWidth / imageHeight;
  const layoutAspectRatio = layout.width / layout.height;
  const renderedImageWidth =
    layoutAspectRatio > imageAspectRatio
      ? layout.height * imageAspectRatio
      : layout.width;
  const renderedImageHeight =
    layoutAspectRatio > imageAspectRatio
      ? layout.height
      : layout.width / imageAspectRatio;
  const imageLeft = (layout.width - renderedImageWidth) / 2;
  const imageTop = (layout.height - renderedImageHeight) / 2;
  const left = imageLeft + (box.x / imageWidth) * renderedImageWidth;
  const top = imageTop + (box.y / imageHeight) * renderedImageHeight;
  const width = (box.width / imageWidth) * renderedImageWidth;
  const height = (box.height / imageHeight) * renderedImageHeight;

  return {
    height: clamp(height, 0, Math.max(0, layout.height - top)),
    left: clamp(left, 0, layout.width),
    top: clamp(top, 0, layout.height),
    width: clamp(width, 0, Math.max(0, layout.width - left)),
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getStatusText({
  hasCandidate,
  hasCreatedCharacter,
  isCheckingCandidate,
  isCreatingCharacter,
  isSavingName,
}: {
  hasCandidate: boolean;
  hasCreatedCharacter: boolean;
  isCheckingCandidate: boolean;
  isCreatingCharacter: boolean;
  isSavingName: boolean;
}) {
  if (isSavingName) {
    return '이름을 저장하고 있어요';
  }

  if (hasCreatedCharacter) {
    return '새 친구 이름을 지어주세요';
  }

  if (isCreatingCharacter) {
    return '캐릭터를 만들고 있어요';
  }

  if (isCheckingCandidate) {
    return '이미지에서 사물을 찾고 있어요';
  }

  if (hasCandidate) {
    return '이 사물로 새 친구를 만들까요?';
  }

  return '확인할 수 있는 사물을 찾지 못했어요';
}

function getApiErrorMessage(error: unknown, fallback: string) {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    return error.response?.data?.message ?? fallback;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

function getCreationLimitModalMessage(
  creationLimit?: CharacterCreationLimit | null,
) {
  if (!creationLimit) {
    return '캐릭터 생성 가능 횟수를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }

  if (!creationLimit.canCreate || creationLimit.remainingCount <= 0) {
    return '오늘 사용할 수 있는 캐릭터 생성 횟수가 없어요. 내일 다시 새로운 친구를 만들어 주세요.';
  }

  return `오늘 캐릭터 생성 횟수가 ${creationLimit.remainingCount}회 남았어요.\n이 사물로 새 친구를 만들까요?`;
}

function getCharacterCreationErrorMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError<ApiResponse<unknown>>(error)) {
    return getApiErrorMessage(error, fallback);
  }

  const status = error.response?.status;
  const serverMessage = error.response?.data?.message?.trim();

  if (status === 400 || status === 422) {
    return '사진 속 사물을 새 친구로 만들기 어려워요. 사물이 더 잘 보이는 사진으로 다시 촬영해 주세요.';
  }

  if (status === 401 || status === 403) {
    return '로그인 정보가 만료되어 새 친구를 만들 수 없어요. 다시 로그인한 뒤 시도해 주세요.';
  }

  if (status === 413) {
    return '사진 용량이 너무 커서 처리하지 못했어요. 조금 더 작은 사진으로 다시 시도해 주세요.';
  }

  if (status === 429) {
    return '새 친구를 만들지 못했어요. 잠깐 뒤 다시 시도해 주세요.';
  }

  if (status && status >= 500) {
    return '새 친구를 만들지 못했어요. 조금 뒤 다시 시도해 주세요.';
  }

  if (serverMessage && isFriendlyKoreanMessage(serverMessage)) {
    return serverMessage;
  }

  return fallback;
}

function isFriendlyKoreanMessage(message: string) {
  const technicalPatterns = [
    /^[A-Z0-9_:-]+$/,
    /\b(error|exception|failed|null|undefined|timeout|stack|trace)\b/i,
    /\b(HTTP|SQL|JSON|S3|500|400|401|403|404|422)\b/i,
  ];

  return (
    /[가-힣]/.test(message) &&
    !technicalPatterns.some((pattern) => pattern.test(message))
  );
}

export default ObjectPhotoConfirmScreen;

import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import type {
  CharacterDetail,
  HiddenPrompt,
  CharacterSummary,
} from '../../types/character';
import {
  formatDateLabel,
  getCharacterDetailDisplayName,
  getCharacterDisplayImageUrl,
  getCharacterDisplayName,
  isCharacterDetail,
} from '../../utils/collection/characterDisplay';
import SettingIcon from '../../assets/icons/common/settingIcon.svg';
import CharacterArtwork from './CharacterArtwork';
import InlineHiddenPromptSection from './InlineHiddenPromptSection';

const DETAIL_PANEL_HEIGHT_RATIO = 0.58;
const DETAIL_PANEL_MIN_HEIGHT = 360;
const DETAIL_PANEL_MAX_HEIGHT = 486;

function CharacterInventoryDetailPanel({
  character,
  editingPrompt,
  hiddenPromptLimit,
  hiddenPromptMaxLength,
  isParentMode,
  isLoading,
  isHiddenPromptActionPending,
  isHiddenPromptEditorVisible,
  isHiddenPromptSaving,
  isStartingConversation,
  isInteractive = true,
  onBackToCharacterPress,
  onCancelPromptEdit,
  onChangePromptDraft,
  onDeleteCharacterPress,
  onDeletePrompt,
  onEditPrompt,
  onNewPromptPress,
  onParentModePress,
  onSavePrompt,
  onStartConversationPress,
  onTimerPress,
  maxPanelHeight,
  panelWidth,
  promptActionErrorMessage,
  promptDraft,
  promptErrorMessage,
  prompts,
  promptsError,
  promptsLoading,
  timerMinutes,
}: {
  character: CharacterDetail | CharacterSummary;
  editingPrompt: HiddenPrompt | null;
  hiddenPromptLimit: number;
  hiddenPromptMaxLength: number;
  isParentMode: boolean;
  isLoading: boolean;
  isHiddenPromptActionPending: boolean;
  isHiddenPromptEditorVisible: boolean;
  isHiddenPromptSaving: boolean;
  isStartingConversation: boolean;
  isInteractive?: boolean;
  onBackToCharacterPress: () => void;
  onCancelPromptEdit: () => void;
  onChangePromptDraft: (draft: string) => void;
  onDeleteCharacterPress: () => void;
  onDeletePrompt: (promptId: number) => void;
  onEditPrompt: (prompt: HiddenPrompt) => void;
  onNewPromptPress: () => void;
  onParentModePress: () => void;
  onSavePrompt: () => void;
  onStartConversationPress: () => void;
  onTimerPress: () => void;
  maxPanelHeight?: number;
  panelWidth?: number;
  promptActionErrorMessage: string;
  promptDraft: string;
  promptErrorMessage: string;
  prompts: HiddenPrompt[];
  promptsError: boolean;
  promptsLoading: boolean;
  timerMinutes: number;
}) {
  const detail = isCharacterDetail(character) ? character : undefined;
  const canStartConversation = !isLoading;
  const { height } = useWindowDimensions();
  const preferredPanelHeight = clamp(
    height * DETAIL_PANEL_HEIGHT_RATIO,
    DETAIL_PANEL_MIN_HEIGHT,
    DETAIL_PANEL_MAX_HEIGHT,
  );
  const detailPanelHeight = maxPanelHeight
    ? Math.min(preferredPanelHeight, maxPanelHeight)
    : preferredPanelHeight;

  return (
    <View
      className="rounded-3xl bg-white px-5 py-3 shadow-sm"
      pointerEvents={isInteractive ? 'auto' : 'none'}
      style={[
        { height: detailPanelHeight },
        panelWidth ? { width: panelWidth } : null,
      ]}
    >
      <View className="flex-row items-center justify-between">
        {isParentMode ? (
          <View className="min-w-0 flex-1 flex-row items-center pr-3">
            <View className="mr-2 h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-background-base">
              <CharacterArtwork
                imageUrl={getCharacterDisplayImageUrl(character)}
                sizeClassName="h-8 w-8"
              />
            </View>
            <Text
              className="min-w-0 flex-1 font-cafe text-xl text-black"
              numberOfLines={1}
            >
              {getCharacterDisplayName(character)}
            </Text>
          </View>
        ) : (
          <View />
        )}
        {isParentMode ? (
          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              className="rounded-full bg-error/10 px-3 py-2"
              onPress={onDeleteCharacterPress}
            >
              <Text className="font-cafe text-xs text-error">캐릭터 삭제</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              className="rounded-full bg-profile-yellow/70 px-4 py-2"
              onPress={onBackToCharacterPress}
            >
              <Text className="font-cafe text-xs text-black/70">
                캐릭터 보기
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="설정"
            className="h-10 w-10 items-center justify-center rounded-full bg-profile-yellow/70"
            onPress={onParentModePress}
          >
            <SettingIcon height={20} width={20} />
          </Pressable>
        )}
      </View>

      <ScrollView
        alwaysBounceVertical={false}
        automaticallyAdjustKeyboardInsets
        bounces={false}
        contentContainerStyle={styles.detailContent}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        style={styles.detailScroll}
      >
        {isParentMode ? (
          <ParentModePanel
            editingPrompt={editingPrompt}
            hiddenPromptLimit={hiddenPromptLimit}
            hiddenPromptMaxLength={hiddenPromptMaxLength}
            isHiddenPromptActionPending={isHiddenPromptActionPending}
            isHiddenPromptEditorVisible={isHiddenPromptEditorVisible}
            isHiddenPromptSaving={isHiddenPromptSaving}
            onCancelPromptEdit={onCancelPromptEdit}
            onChangePromptDraft={onChangePromptDraft}
            onDeletePrompt={onDeletePrompt}
            onEditPrompt={onEditPrompt}
            onNewPromptPress={onNewPromptPress}
            onSavePrompt={onSavePrompt}
            promptActionErrorMessage={promptActionErrorMessage}
            promptDraft={promptDraft}
            promptErrorMessage={promptErrorMessage}
            prompts={prompts}
            promptsError={promptsError}
            promptsLoading={promptsLoading}
          />
        ) : (
          <CharacterModePanel
            canStartConversation={canStartConversation}
            character={character}
            detail={detail}
            isInteractive={isInteractive}
            isStartingConversation={isStartingConversation}
            onStartConversationPress={onStartConversationPress}
            onTimerPress={onTimerPress}
            timerMinutes={timerMinutes}
          />
        )}
      </ScrollView>
    </View>
  );
}

function CharacterModePanel({
  canStartConversation,
  character,
  detail,
  isInteractive,
  isStartingConversation,
  onStartConversationPress,
  onTimerPress,
  timerMinutes,
}: {
  canStartConversation: boolean;
  character: CharacterDetail | CharacterSummary;
  detail?: CharacterDetail;
  isInteractive: boolean;
  isStartingConversation: boolean;
  onStartConversationPress: () => void;
  onTimerPress: () => void;
  timerMinutes: number;
}) {
  const idleY = useSharedValue(0);
  const idleRotate = useSharedValue(0);
  const [expandedInfo, setExpandedInfo] = useState<{
    key: string;
    text: string;
  } | null>(null);
  const expandedInfoTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  function showExpandedInfo(key: string, text: string | null | undefined) {
    if (!text) {
      return;
    }

    if (expandedInfoTimeoutRef.current) {
      clearTimeout(expandedInfoTimeoutRef.current);
    }

    setExpandedInfo({ key, text });
    expandedInfoTimeoutRef.current = setTimeout(() => {
      setExpandedInfo(null);
    }, 1800);
  }

  useEffect(() => {
    if (!isInteractive) {
      idleY.value = 0;
      idleRotate.value = 0;
      return;
    }

    idleY.value = withRepeat(
      withSequence(
        withTiming(-4, { duration: 950, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1150, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
    idleRotate.value = withRepeat(
      withSequence(
        withTiming(-2, { duration: 1300, easing: Easing.inOut(Easing.quad) }),
        withTiming(2, { duration: 1300, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 900, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [idleRotate, idleY, isInteractive]);

  useEffect(() => {
    return () => {
      if (expandedInfoTimeoutRef.current) {
        clearTimeout(expandedInfoTimeoutRef.current);
      }
    };
  }, []);

  const idleStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: idleY.value },
      { rotate: `${idleRotate.value}deg` },
    ],
  }));
  const personalityLabel =
    detail?.personality?.personalityDisplayName ??
    detail?.personality?.personalityName;

  return (
    <View className="flex-1 justify-between">
      <View className=" items-center justify-center">
        <Animated.View
          className="items-center justify-center"
          style={idleStyle}
        >
          <CharacterArtwork
            imageUrl={getCharacterDisplayImageUrl(character)}
            sizeClassName="h-48 w-48"
          />
        </Animated.View>
      </View>

      <Text
        className="-mt-5 text-center font-cafe text-3xl text-black"
        numberOfLines={1}
      >
        {getCharacterDetailDisplayName(character)}
      </Text>

      <View className="relative items-center gap-2">
        <View className="w-10/12 flex-row gap-2">
          <InfoPill
            expandedText={
              expandedInfo?.key === 'objectName' ? expandedInfo.text : undefined
            }
            label="태어난 물건"
            value={detail?.objectName ?? character.objectName ?? '준비 중'}
            onPress={() =>
              showExpandedInfo(
                'objectName',
                detail?.objectName ?? character.objectName,
              )
            }
          />
          <InfoPill
            label="처음 만난 날"
            value={formatDateLabel(detail?.createdAt)}
          />
        </View>

        <View className="w-10/12 flex-row gap-2">
          <InfoPill
            expandedText={
              expandedInfo?.key === 'personality'
                ? expandedInfo.text
                : undefined
            }
            label="성격"
            value={personalityLabel ?? '준비 중'}
            onPress={() => showExpandedInfo('personality', personalityLabel)}
          />
          <InfoPill
            expandedText={
              expandedInfo?.key === 'speakingStyle'
                ? expandedInfo.text
                : undefined
            }
            label="말투"
            value={detail?.speakingStyle ?? '준비 중'}
            onPress={() =>
              showExpandedInfo('speakingStyle', detail?.speakingStyle)
            }
          />
        </View>

        <View className="mt-4 w-10/12 flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityState={{
              disabled: isStartingConversation || !canStartConversation,
            }}
            className="flex-1 rounded-2xl bg-primary px-4 py-3 shadow-sm"
            disabled={isStartingConversation || !canStartConversation}
            onPress={onStartConversationPress}
          >
            <Text className="text-center font-cafe text-base text-black">
              같이 대화하기
            </Text>
          </Pressable>
          <Pressable
            accessibilityLabel={`대화 시간 ${timerMinutes}분 설정`}
            accessibilityRole="button"
            className="h-12 w-12 items-center justify-center rounded-2xl bg-primary shadow-sm"
            onPress={onTimerPress}
          >
            <TimerIcon />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function TimerIcon() {
  return (
    <Svg height={24} viewBox="0 0 24 24" width={24}>
      <Circle
        cx={12}
        cy={13}
        fill="none"
        r={7}
        stroke="#111111"
        strokeLinecap="round"
        strokeWidth={2}
      />
      <Path
        d="M12 9V13L15 15"
        fill="none"
        stroke="#111111"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
      />
      <Path
        d="M9 3H15"
        fill="none"
        stroke="#111111"
        strokeLinecap="round"
        strokeWidth={2}
      />
      <Path
        d="M12 3V6"
        fill="none"
        stroke="#111111"
        strokeLinecap="round"
        strokeWidth={2}
      />
    </Svg>
  );
}

function ParentModePanel({
  editingPrompt,
  hiddenPromptLimit,
  hiddenPromptMaxLength,
  isHiddenPromptActionPending,
  isHiddenPromptEditorVisible,
  isHiddenPromptSaving,
  onCancelPromptEdit,
  onChangePromptDraft,
  onDeletePrompt,
  onEditPrompt,
  onNewPromptPress,
  onSavePrompt,
  promptActionErrorMessage,
  promptDraft,
  promptErrorMessage,
  prompts,
  promptsError,
  promptsLoading,
}: {
  editingPrompt: HiddenPrompt | null;
  hiddenPromptLimit: number;
  hiddenPromptMaxLength: number;
  isHiddenPromptActionPending: boolean;
  isHiddenPromptEditorVisible: boolean;
  isHiddenPromptSaving: boolean;
  onCancelPromptEdit: () => void;
  onChangePromptDraft: (draft: string) => void;
  onDeletePrompt: (promptId: number) => void;
  onEditPrompt: (prompt: HiddenPrompt) => void;
  onNewPromptPress: () => void;
  onSavePrompt: () => void;
  promptActionErrorMessage: string;
  promptDraft: string;
  promptErrorMessage: string;
  prompts: HiddenPrompt[];
  promptsError: boolean;
  promptsLoading: boolean;
}) {
  return (
    <View className="mt-4 flex-1">
      <InlineHiddenPromptSection
        canAddPrompt={prompts.length < hiddenPromptLimit}
        editingPrompt={editingPrompt}
        errorMessage={promptActionErrorMessage}
        hiddenPromptLimit={hiddenPromptLimit}
        hiddenPromptMaxLength={hiddenPromptMaxLength}
        isActionPending={isHiddenPromptActionPending}
        isEditorVisible={isHiddenPromptEditorVisible}
        isLoading={promptsLoading}
        isSaving={isHiddenPromptSaving}
        onCancelEdit={onCancelPromptEdit}
        onChangeDraft={onChangePromptDraft}
        onDeletePrompt={onDeletePrompt}
        onEditPrompt={onEditPrompt}
        onNewPromptPress={onNewPromptPress}
        onSavePrompt={onSavePrompt}
        promptDraft={promptDraft}
        promptErrorMessage={promptErrorMessage}
        prompts={prompts}
        promptsError={promptsError}
      />
    </View>
  );
}

function InfoPill({
  expandedText,
  label,
  onPress,
  value,
}: {
  expandedText?: string;
  label: string;
  onPress?: () => void;
  value: string;
}) {
  return (
    <View className="relative flex-1">
      {expandedText ? (
        <View className="absolute -top-10 left-0 right-0 z-10 items-center">
          <View className="max-w-full rounded-2xl bg-white px-4 py-2 shadow-sm">
            <Text className="text-center font-cafe text-sm leading-5 text-black">
              {expandedText}
            </Text>
          </View>
        </View>
      ) : null}
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        className="rounded-2xl bg-background-base px-3 py-3"
        disabled={!onPress}
        onPress={onPress}
      >
        <Text className="text-center font-cafeAir text-[11px] text-black/45">
          {label}
        </Text>
        <Text
          className="mt-1 text-center font-cafe text-sm text-black"
          numberOfLines={1}
        >
          {value}
        </Text>
      </Pressable>
    </View>
  );
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export default CharacterInventoryDetailPanel;

const styles = StyleSheet.create({
  detailContent: {
    flexGrow: 1,
    paddingBottom: 20,
  },
  detailScroll: {
    flex: 1,
  },
});

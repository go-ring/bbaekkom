import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import type { HiddenPrompt } from '../../types/character';

function InlineHiddenPromptSection({
  canAddPrompt,
  editingPrompt,
  errorMessage,
  hiddenPromptLimit,
  hiddenPromptMaxLength,
  isActionPending,
  isEditorVisible,
  isLoading,
  isSaving,
  onCancelEdit,
  onChangeDraft,
  onDeletePrompt,
  onEditPrompt,
  onNewPromptPress,
  onSavePrompt,
  promptDraft,
  promptErrorMessage,
  prompts,
  promptsError,
}: {
  canAddPrompt: boolean;
  editingPrompt: HiddenPrompt | null;
  errorMessage: string;
  hiddenPromptLimit: number;
  hiddenPromptMaxLength: number;
  isActionPending: boolean;
  isEditorVisible: boolean;
  isLoading: boolean;
  isSaving: boolean;
  onCancelEdit: () => void;
  onChangeDraft: (draft: string) => void;
  onDeletePrompt: (promptId: number) => void;
  onEditPrompt: (prompt: HiddenPrompt) => void;
  onNewPromptPress: () => void;
  onSavePrompt: () => void;
  promptDraft: string;
  promptErrorMessage: string;
  prompts: HiddenPrompt[];
  promptsError: boolean;
}) {
  const [deleteTargetPrompt, setDeleteTargetPrompt] =
    useState<HiddenPrompt | null>(null);
  const isEditingExistingPrompt = editingPrompt !== null;

  const confirmDeletePrompt = () => {
    if (!deleteTargetPrompt) {
      return;
    }

    onDeletePrompt(deleteTargetPrompt.hiddenPromptId);
    setDeleteTargetPrompt(null);
  };

  return (
    <View className="flex-1 rounded-3xl border border-black/5 bg-white px-3 py-3 shadow-sm">
      <View className="flex-row items-center justify-between">
        <View className="min-w-0 flex-1 flex-row items-center pr-3">
          <Text className="font-cafe text-sm text-black">비밀 규칙</Text>
        </View>
        <View className="mr-2 rounded-full bg-background-bubble px-2 py-1">
          <Text className="font-cafe text-[11px] text-black/55">
            {prompts.length}/{hiddenPromptLimit}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          className={`rounded-full px-3 py-1.5 ${
            canAddPrompt ? 'bg-profile-yellow' : 'bg-background-gray'
          }`}
          disabled={!canAddPrompt || isActionPending || isEditorVisible}
          onPress={onNewPromptPress}
        >
          <Text className="font-cafe text-xs text-black">추가</Text>
        </Pressable>
      </View>

      {errorMessage ? (
        <Text className="mt-1.5 font-cafeAir text-xs text-error">
          {errorMessage}
        </Text>
      ) : null}

      <ScrollView
        className="mt-2 flex-1"
        contentContainerClassName="gap-2 pb-1"
        showsVerticalScrollIndicator={false}
      >
        {isLoading ? (
          <PromptStateText text="비밀 규칙을 불러오는 중이에요." />
        ) : promptsError ? (
          <PromptStateText isError text="비밀 규칙을 불러오지 못했어요." />
        ) : prompts.length > 0 ? (
          prompts.map((prompt) => (
            <View
              key={prompt.hiddenPromptId}
              className="rounded-2xl border border-black/5 bg-background-bubble px-3 py-2.5"
            >
              <View className="flex-row">
                <View className="mr-2 mt-0.5 h-5 w-5 items-center justify-center rounded-full bg-white">
                  <Text className="font-cafe text-[10px] text-black/45">
                    {prompts.indexOf(prompt) + 1}
                  </Text>
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="font-cafe text-[13px] leading-5 text-black/80">
                    {prompt.prompt}
                  </Text>
                  <View className="mt-2 flex-row justify-end gap-2">
                    <Pressable
                      accessibilityRole="button"
                      className="rounded-full bg-white px-3 py-1.5"
                      disabled={isActionPending || isEditorVisible}
                      onPress={() => onEditPrompt(prompt)}
                    >
                      <Text className="font-cafe text-xs text-black/60">
                        수정
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      className="rounded-full bg-error/10 px-3 py-1.5"
                      disabled={isActionPending || isEditorVisible}
                      onPress={() => setDeleteTargetPrompt(prompt)}
                    >
                      <Text className="font-cafe text-xs text-error">삭제</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          ))
        ) : (
          <Pressable
            accessibilityRole="button"
            className="rounded-2xl bg-white px-4 py-3"
            disabled={isActionPending || isEditorVisible}
            onPress={onNewPromptPress}
          >
            <Text className="text-center font-cafeAir text-xs text-black/45">
              아직 비밀 규칙이 없어요.
            </Text>
            <Text className="mt-1 text-center font-cafe text-xs text-primary">
              첫 비밀 규칙 만들기
            </Text>
          </Pressable>
        )}
      </ScrollView>

      <Modal
        animationType="fade"
        onRequestClose={onCancelEdit}
        transparent
        visible={isEditorVisible}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1 justify-end bg-black/35"
        >
          <Pressable className="flex-1" onPress={onCancelEdit} />
          <View className="rounded-t-[32px] bg-white px-5 pb-6 pt-4 shadow-sm">
            <View className="mb-5 items-center">
              <View className="h-1.5 w-12 rounded-full bg-zinc-200" />
            </View>
            <Text className="font-cafe text-xl text-black">
              {isEditingExistingPrompt ? '비밀 규칙 수정' : '비밀 규칙 추가'}
            </Text>
            <Text className="mt-1 font-cafeAir text-sm text-black/50">
              아이와 대화할 때 지켜야 할 내용을 적어주세요.
            </Text>
            <View className="mt-4">
              <SecretRuleEditor
                hiddenPromptMaxLength={hiddenPromptMaxLength}
                isSaving={isSaving}
                onCancelEdit={onCancelEdit}
                onChangeDraft={onChangeDraft}
                onSavePrompt={onSavePrompt}
                promptDraft={promptDraft}
                promptErrorMessage={promptErrorMessage}
                submitLabel={isEditingExistingPrompt ? '수정' : '저장'}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => setDeleteTargetPrompt(null)}
        transparent
        visible={deleteTargetPrompt !== null}
      >
        <View className="flex-1 items-center justify-center bg-black/35 px-8">
          <View className="w-full rounded-3xl bg-white px-5 py-6 shadow-sm">
            <Text className="text-center font-cafe text-xl text-black">
              비밀 규칙을 삭제할까요?
            </Text>
            <Text className="mt-2 text-center font-cafeAir text-sm leading-5 text-black/55">
              삭제한 비밀 규칙은 다시 되돌릴 수 없어요.
            </Text>
            <View className="mt-6 flex-row gap-2">
              <Pressable
                accessibilityRole="button"
                className="flex-1 rounded-2xl bg-background-gray py-3"
                onPress={() => setDeleteTargetPrompt(null)}
              >
                <Text className="text-center font-cafe text-sm text-black/60">
                  취소
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                className="flex-1 rounded-2xl bg-error py-3"
                disabled={isActionPending}
                onPress={confirmDeletePrompt}
              >
                <Text className="text-center font-cafe text-sm text-white">
                  삭제
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function SecretRuleEditor({
  hiddenPromptMaxLength,
  isSaving,
  onCancelEdit,
  onChangeDraft,
  onSavePrompt,
  promptDraft,
  promptErrorMessage,
  submitLabel,
}: {
  hiddenPromptMaxLength: number;
  isSaving: boolean;
  onCancelEdit: () => void;
  onChangeDraft: (draft: string) => void;
  onSavePrompt: () => void;
  promptDraft: string;
  promptErrorMessage: string;
  submitLabel: string;
}) {
  return (
    <View>
      <TextInput
        className="min-h-14 rounded-2xl bg-background-base px-3 py-2.5 font-cafe text-[13px] leading-5 text-black"
        maxLength={hiddenPromptMaxLength}
        multiline
        onChangeText={onChangeDraft}
        placeholder="아이에게 알려줄 비밀 규칙을 적어주세요."
        placeholderTextColor="#9CA3AF"
        textAlignVertical="top"
        value={promptDraft}
      />
      <View className="mt-1.5 flex-row items-center justify-between">
        <Text className="font-cafeAir text-xs text-error">
          {promptErrorMessage}
        </Text>
        <Text className="font-cafeAir text-xs text-black/40">
          {promptDraft.length}/{hiddenPromptMaxLength}
        </Text>
      </View>
      <View className="mt-2 flex-row gap-2">
        <Pressable
          accessibilityRole="button"
          className="flex-1 rounded-2xl bg-background-gray py-2"
          disabled={isSaving}
          onPress={onCancelEdit}
        >
          <Text className="text-center font-cafe text-sm text-black/60">
            취소
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          className="flex-1 rounded-2xl bg-profile-yellow py-2"
          disabled={isSaving || promptDraft.trim().length === 0}
          onPress={onSavePrompt}
        >
          <Text className="text-center font-cafe text-sm text-black">
            {isSaving ? '저장 중' : submitLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function PromptStateText({
  isError = false,
  text,
}: {
  isError?: boolean;
  text: string;
}) {
  return (
    <Text
      className={`py-6 text-center font-cafeAir text-sm ${
        isError ? 'text-error' : 'text-black/45'
      }`}
    >
      {text}
    </Text>
  );
}

export default InlineHiddenPromptSection;

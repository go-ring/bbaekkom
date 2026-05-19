package com.samulnori.bbaekkom.domain.chat.service;

import com.samulnori.bbaekkom.common.enums.ChatSseEventType;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.SqidsUtils;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiAssistantMessageResponse;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiMessageResponse;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiSmartThingsCommandResponse;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiTtsResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatConversationErrorResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatConversationResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatConversationSystemExtraResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatConversationSmartThingsCommandResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatConversationTtsResponse;
import com.samulnori.bbaekkom.domain.chat.service.result.ChatPersistedMessageResult;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class ChatConversationSseService {

    private final ChatSseService chatSseService;
    private final SqidsUtils sqidsUtils;

    public void sendCompleted(
            Long chatSessionId,
            ChatPersistedMessageResult persistedMessages,
            ChatAiMessageResponse response) {

        try {
            String encodedSessionId = sqidsUtils.encode(chatSessionId);
            ChatConversationResponse conversationResponse = ChatConversationResponse.from(
                    encodedSessionId,
                    persistedMessages.getUserMessage(),
                    persistedMessages.getSystemMessage(),
                    createSystemExtra(response));
            chatSseService.sendToClient(chatSessionId, ChatSseEventType.CONVERSATION, conversationResponse);
        } catch (BbaekkomException e) {
            log.warn(
                    "SSE conversation event delivery failed - chatSessionId: {}, errorCode: {}, message: {}",
                    chatSessionId,
                    e.getErrorCode().name(),
                    e.getMessage());
        } catch (RuntimeException e) {
            log.warn("Unexpected SSE conversation event delivery error - chatSessionId: {}", chatSessionId, e);
        }
    }

    public void sendTransient(Long chatSessionId, ChatAiMessageResponse response) {
        try {
            String encodedSessionId = sqidsUtils.encode(chatSessionId);
            ChatConversationResponse conversationResponse = ChatConversationResponse.transientFrom(
                    encodedSessionId,
                    response.getResponse(),
                    createSystemExtra(response));
            chatSseService.sendToClient(chatSessionId, ChatSseEventType.CONVERSATION, conversationResponse);
        } catch (BbaekkomException e) {
            log.warn(
                    "SSE transient conversation event delivery failed - chatSessionId: {}, errorCode: {}, message: {}",
                    chatSessionId,
                    e.getErrorCode().name(),
                    e.getMessage());
        } catch (RuntimeException e) {
            log.warn("Unexpected SSE transient conversation event delivery error - chatSessionId: {}", chatSessionId, e);
        }
    }

    public void sendFailed(Long chatSessionId, Throwable cause) {
        try {
            ErrorCode errorCode = resolveErrorCode(cause);
            ChatConversationErrorResponse errorResponse = ChatConversationErrorResponse.from(
                    sqidsUtils.encode(chatSessionId),
                    errorCode.name(),
                    errorCode.getMessage());
            chatSseService.sendToClient(chatSessionId, ChatSseEventType.CONVERSATION, errorResponse);
        } catch (BbaekkomException e) {
            log.warn(
                    "SSE error event delivery failed - chatSessionId: {}, errorCode: {}, message: {}",
                    chatSessionId,
                    e.getErrorCode().name(),
                    e.getMessage());
        } catch (RuntimeException e) {
            log.warn("Unexpected SSE error event delivery error - chatSessionId: {}", chatSessionId, e);
        }
    }

    private ErrorCode resolveErrorCode(Throwable cause) {
        if (cause instanceof BbaekkomException e) {
            return e.getErrorCode();
        }
        return ErrorCode.AI_CHAT_MESSAGE_PROCESSING_FAILED;
    }

    private ChatConversationSystemExtraResponse createSystemExtra(ChatAiMessageResponse response) {
        ChatAiAssistantMessageResponse system = response.getResponse();
        return ChatConversationSystemExtraResponse.builder()
                .displayText(system.getDisplayText())
                .ttsText(system.getTtsText())
                .emotion(system.getEmotion())
                .animation(system.getAnimation())
                .tts(createTtsResponse(system.getTts()))
                .smartThingsCommands(createSmartThingsCommands(system.getSmartThingsCommands()))
                .build();
    }

    private List<ChatConversationSmartThingsCommandResponse> createSmartThingsCommands(
            List<ChatAiSmartThingsCommandResponse> commands) {
        if (commands == null || commands.isEmpty()) {
            return List.of();
        }
        return commands.stream()
                .map(command -> ChatConversationSmartThingsCommandResponse.builder()
                        .timing(command.getTiming())
                        .command(command.getCommand())
                        .build())
                .toList();
    }

    private ChatConversationTtsResponse createTtsResponse(ChatAiTtsResponse tts) {
        if (tts == null) {
            return null;
        }

        return ChatConversationTtsResponse.builder()
                .contentType(tts.getContentType())
                .encoding(tts.getEncoding())
                .sampleRateHertz(tts.getSampleRateHertz())
                .base64(tts.getBase64())
                .build();
    }
}

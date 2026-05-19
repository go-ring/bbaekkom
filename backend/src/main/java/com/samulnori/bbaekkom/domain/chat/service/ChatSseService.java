package com.samulnori.bbaekkom.domain.chat.service;

import com.samulnori.bbaekkom.common.enums.ChatSseEventType;
import com.samulnori.bbaekkom.common.enums.ChatSseStatus;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.common.util.SqidsUtils;
import com.samulnori.bbaekkom.domain.character.service.CharacterRenderResourceService;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatSubscribeResponse;
import com.samulnori.bbaekkom.domain.chat.entity.ChatSession;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Slf4j
@Service
@RequiredArgsConstructor
public class ChatSseService {

    private final SqidsUtils sqidsUtils;
    private final OwnershipValidator ownershipValidator;
    private final CharacterRenderResourceService characterRenderResourceService;

    private final Map<Long, SseEmitter> emitters = new ConcurrentHashMap<>();

    public SseEmitter subscribe(Long userId, Long profileId, String encodedSessionId) {
        Long chatSessionId = sqidsUtils.decode(encodedSessionId);
        if (chatSessionId == null) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_NOT_FOUND);
        }

        ChatSession chatSession = ownershipValidator.validateChatSessionOwnerInProfile(profileId, chatSessionId, userId);
        if (!chatSession.getIsActive()) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_ALREADY_ENDED);
        }

        long timeoutMs = (chatSession.getRequestedTimerMinutes() + 5) * 60 * 1000L;
        SseEmitter emitter = new SseEmitter(timeoutMs);
        ChatSubscribeResponse initData = ChatSubscribeResponse.builder()
                .status(ChatSseStatus.CONNECTED)
                .chatSessionId(encodedSessionId)
                .character(characterRenderResourceService.getRenderResource(chatSession.getCharacter()))
                .build();

        emitter.onCompletion(() -> {
            log.info("SSE connection completed - chatSessionId: {}", chatSessionId);
            emitters.remove(chatSessionId, emitter);
        });
        emitter.onTimeout(() -> {
            log.info("SSE connection timed out - chatSessionId: {}", chatSessionId);
            emitters.remove(chatSessionId, emitter);
        });
        emitter.onError((e) -> {
            if (isDisconnectedClient(e)) {
                log.debug("SSE client already disconnected - chatSessionId: {}, message: {}",
                        chatSessionId,
                        e.getMessage());
            } else {
                log.warn("SSE connection error - chatSessionId: {}", chatSessionId, e);
            }
            emitters.remove(chatSessionId, emitter);
        });

        SseEmitter oldEmitter = emitters.remove(chatSessionId);
        if (oldEmitter != null) {
            log.info("Closing previous SSE connection - chatSessionId: {}", chatSessionId);
            oldEmitter.complete();
        }
        emitters.put(chatSessionId, emitter);

        log.info("SSE connection created - chatSessionId: {}, timeout: {}ms", chatSessionId, timeoutMs);

        sendToClient(chatSessionId, ChatSseEventType.INIT, initData);

        return emitter;
    }

    public void sendToClient(Long chatSessionId, ChatSseEventType eventType, Object data) {
        SseEmitter emitter = emitters.get(chatSessionId);
        if (emitter == null) {
            return;
        }

        try {
            emitter.send(SseEmitter.event()
                    .name(eventType.getValue())
                    .data(data));
        } catch (IOException e) {
            emitters.remove(chatSessionId, emitter);
            if (isDisconnectedClient(e)) {
                log.debug("SSE send skipped because client disconnected - chatSessionId: {}, eventType: {}",
                        chatSessionId,
                        eventType);
                return;
            }
            log.warn("SSE send failed - chatSessionId: {}", chatSessionId, e);
            throw new BbaekkomException(ErrorCode.SSE_SEND_ERROR);
        }
    }

    public void completeSession(Long chatSessionId) {
        SseEmitter emitter = emitters.remove(chatSessionId);
        if (emitter == null) {
            log.info("No SSE connection to close - chatSessionId: {}", chatSessionId);
            return;
        }

        ChatSubscribeResponse endData = ChatSubscribeResponse.builder()
                .status(ChatSseStatus.DISCONNECTED)
                .chatSessionId(sqidsUtils.encode(chatSessionId))
                .build();

        try {
            emitter.send(SseEmitter.event()
                    .name(ChatSseEventType.END.getValue())
                    .data(endData));
        } catch (RuntimeException | IOException e) {
            if (isDisconnectedClient(e)) {
                log.debug("SSE end event skipped because client disconnected - chatSessionId: {}, message: {}",
                        chatSessionId,
                        e.getMessage());
            } else {
                log.warn("SSE end event send failed - chatSessionId: {}", chatSessionId, e);
            }
        } finally {
            try {
                emitter.complete();
            } catch (RuntimeException e) {
                if (isDisconnectedClient(e)) {
                    log.debug("SSE emitter was already closed - chatSessionId: {}, message: {}",
                            chatSessionId,
                            e.getMessage());
                } else {
                    throw e;
                }
            }
            log.info("SSE connection cleaned up - chatSessionId: {}", chatSessionId);
        }
    }

    private boolean isDisconnectedClient(Throwable error) {
        Throwable current = error;
        while (current != null) {
            if (current instanceof AsyncRequestNotUsableException
                    || "ClientAbortException".equals(current.getClass().getSimpleName())) {
                return true;
            }
            String message = current.getMessage();
            if (message != null && (message.contains("Broken pipe")
                    || message.contains("Connection reset")
                    || message.contains("connection was aborted")
                    || message.contains("disconnected client")
                    || message.contains("ServletOutputStream failed to flush"))) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }
}

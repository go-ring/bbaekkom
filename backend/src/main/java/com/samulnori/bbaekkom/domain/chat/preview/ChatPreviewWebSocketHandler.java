package com.samulnori.bbaekkom.domain.chat.preview;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.config.AiClientProperties;
import java.io.IOException;
import java.net.URI;
import java.net.URLDecoder;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Queue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.BinaryMessage;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.BinaryWebSocketHandler;

@Slf4j
@Component
@RequiredArgsConstructor
public class ChatPreviewWebSocketHandler extends BinaryWebSocketHandler {

    private static final Pattern PREVIEW_PATH_PATTERN = Pattern.compile(
            "/ws/v1/profiles/(\\d+)/chats/([^/]+)/preview");
    private static final int MAX_PENDING_TEXT_MESSAGES = 16;
    private static final int MAX_PENDING_BINARY_MESSAGES = 64;
    private static final int MAX_BINARY_AUDIO_BYTES = 64 * 1024;

    private final ChatPreviewSessionValidator sessionValidator;
    private final AiClientProperties aiClientProperties;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newHttpClient();
    private final Map<String, PreviewSessionState> sessions = new ConcurrentHashMap<>();

    public void closeSession(Long chatSessionId) {
        List<Map.Entry<String, PreviewSessionState>> targetSessions = sessions.entrySet().stream()
                .filter(entry -> entry.getValue().validatedSession.chatSessionId().equals(chatSessionId))
                .toList();
        if (targetSessions.isEmpty()) {
            log.debug("No preview websocket to close - chatSessionId: {}", chatSessionId);
            return;
        }

        targetSessions.forEach(entry -> {
            PreviewSessionState state = entry.getValue();
            if (!sessions.remove(entry.getKey(), state)) {
                return;
            }
            closePreviewSession(state);
        });
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        try {
            PreviewPath previewPath = parsePath(session);
            ChatPreviewSessionValidator.ValidatedPreviewSession validatedSession =
                    sessionValidator.validate(
                            previewPath.profileId(),
                            previewPath.encodedChatSessionId(),
                            extractToken(session.getUri()));
            PreviewSessionState state = new PreviewSessionState(session, validatedSession);
            sessions.put(session.getId(), state);
            connectAiWebSocket(state);
        } catch (BbaekkomException e) {
            sendError(session, e.getErrorCode().name(), e.getMessage());
            session.close(CloseStatus.POLICY_VIOLATION);
        } catch (RuntimeException e) {
            log.warn("Chat preview websocket validation failed", e);
            sendError(session, "PREVIEW_SESSION_VALIDATION_FAILED", "Preview connection failed.");
            session.close(CloseStatus.POLICY_VIOLATION);
        }
    }

    @Override
    protected void handleTextMessage(WebSocketSession session, TextMessage message) {
        PreviewSessionState state = sessions.get(session.getId());
        if (state == null) {
            return;
        }

        try {
            JsonNode root = objectMapper.readTree(message.getPayload());
            String type = root.path("type").asText("");
            if ("ping".equals(type)) {
                sendJson(session, Map.of("type", "pong"));
                return;
            }
            if ("session_end".equals(type)) {
                session.close(CloseStatus.NORMAL);
                return;
            }
            if (!isSupportedControlMessage(root)) {
                sendErrorQuietly(session, "INVALID_PREVIEW_CONTROL_MESSAGE", "Invalid preview control message.");
                return;
            }
            if ("speech_start".equals(type)) {
                reconnectAiWebSocketIfNeeded(state);
            }
        } catch (IOException e) {
            sendErrorQuietly(session, "INVALID_PREVIEW_CONTROL_MESSAGE", "Invalid preview control message.");
            return;
        }

        forwardTextToAi(state, message.getPayload());
    }

    @Override
    protected void handleBinaryMessage(WebSocketSession session, BinaryMessage message) {
        PreviewSessionState state = sessions.get(session.getId());
        if (state == null) {
            return;
        }

        ByteBuffer payload = message.getPayload();
        if (payload.remaining() == 0 || payload.remaining() > MAX_BINARY_AUDIO_BYTES
                || payload.remaining() % 2 != 0) {
            sendErrorQuietly(session, "INVALID_PREVIEW_AUDIO_CHUNK", "Invalid preview audio chunk.");
            return;
        }
        ByteBuffer copy = ByteBuffer.allocate(payload.remaining());
        copy.put(payload);
        copy.flip();
        if (state.aiWebSocket == null) {
            offerPendingBinaryMessage(state, copy);
            return;
        }
        enqueueAiBinary(state, copy);
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        PreviewSessionState state = sessions.remove(session.getId());
        if (state != null && state.aiWebSocket != null) {
            state.aiClosed = true;
            state.aiWebSocket.sendClose(WebSocket.NORMAL_CLOSURE, "client closed");
        }
        log.info("Chat preview websocket closed - sessionId: {}, status: {}", session.getId(), status);
    }

    @Override
    public void handleTransportError(WebSocketSession session, Throwable exception) throws Exception {
        log.warn("Chat preview websocket transport error - sessionId: {}", session.getId(), exception);
        session.close(CloseStatus.SERVER_ERROR);
    }

    private void connectAiWebSocket(PreviewSessionState state) {
        state.aiClosed = false;
        URI aiUri = createAiPreviewUri(state.validatedSession.chatSessionId());
        httpClient.newWebSocketBuilder()
                .connectTimeout(java.time.Duration.ofMillis(aiClientProperties.getConnectTimeoutMs()))
                .buildAsync(aiUri, new AiPreviewWebSocketListener(state))
                .orTimeout(aiClientProperties.getConnectTimeoutMs(), TimeUnit.MILLISECONDS)
                .whenComplete((webSocket, throwable) -> {
                    if (throwable != null) {
                        state.aiClosed = true;
                        log.warn(
                                "AI preview websocket connection failed - chatSessionId: {}",
                                state.validatedSession.chatSessionId(),
                                throwable);
                        sendErrorQuietly(
                                state.clientSession,
                                "PREVIEW_AI_CONNECTION_FAILED",
                                "Preview is temporarily unavailable.");
                        return;
                    }
                    state.aiWebSocket = webSocket;
                    notifyClientConnected(state);
                    flushPendingMessages(state);
                });
    }

    private void reconnectAiWebSocketIfNeeded(PreviewSessionState state) {
        if (state.aiWebSocket != null && !state.aiClosed) {
            return;
        }

        state.aiWebSocket = null;
        synchronized (state.sendLock) {
            state.sendChain = CompletableFuture.completedFuture(null);
        }
        connectAiWebSocket(state);
    }

    private void forwardTextToAi(PreviewSessionState state, String payload) {
        if (state.aiClosed) {
            return;
        }
        if (state.aiWebSocket == null) {
            offerPendingTextMessage(state, payload);
            return;
        }
        enqueueAiText(state, payload);
    }

    private void flushPendingMessages(PreviewSessionState state) {
        if (state.aiWebSocket == null || state.aiClosed) {
            return;
        }

        String textPayload;
        while ((textPayload = state.pendingTextMessages.poll()) != null) {
            enqueueAiText(state, textPayload);
        }

        ByteBuffer binaryPayload;
        while ((binaryPayload = state.pendingBinaryMessages.poll()) != null) {
            enqueueAiBinary(state, binaryPayload);
        }
    }

    private void enqueueAiText(PreviewSessionState state, String payload) {
        synchronized (state.sendLock) {
            state.sendChain = state.sendChain
                    .thenCompose(ignored -> {
                        if (state.aiWebSocket == null || state.aiClosed) {
                            return CompletableFuture.<Void>completedFuture(null);
                        }
                        return state.aiWebSocket.sendText(payload, true).thenApply(webSocket -> (Void) null);
                    })
                    .exceptionally(error -> {
                        handleAiSendFailure(state, error);
                        return null;
                    });
        }
    }

    private void enqueueAiBinary(PreviewSessionState state, ByteBuffer payload) {
        ByteBuffer copy = ByteBuffer.allocate(payload.remaining());
        copy.put(payload);
        copy.flip();
        synchronized (state.sendLock) {
            state.sendChain = state.sendChain
                    .thenCompose(ignored -> {
                        if (state.aiWebSocket == null || state.aiClosed) {
                            return CompletableFuture.<Void>completedFuture(null);
                        }
                        return state.aiWebSocket.sendBinary(copy, true).thenApply(webSocket -> (Void) null);
                    })
                    .exceptionally(error -> {
                        handleAiSendFailure(state, error);
                        return null;
                    });
        }
    }

    private void handleAiSendFailure(PreviewSessionState state, Throwable error) {
        state.aiClosed = true;
        log.warn(
                "AI preview websocket send failed - chatSessionId: {}",
                state.validatedSession.chatSessionId(),
                error);
        sendErrorQuietly(
                state.clientSession,
                "STREAMING_STT_PROVIDER_ERROR",
                "Preview is temporarily unavailable.");
    }

    private void closePreviewSession(PreviewSessionState state) {
        try {
            if (state.clientSession.isOpen()) {
                state.clientSession.close(CloseStatus.NORMAL);
            }
        } catch (IOException | RuntimeException e) {
            log.warn(
                    "Preview websocket close failed - chatSessionId: {}",
                    state.validatedSession.chatSessionId(),
                    e);
        }

        try {
            if (state.aiWebSocket != null) {
                state.aiClosed = true;
                state.aiWebSocket.sendClose(WebSocket.NORMAL_CLOSURE, "session closed");
            }
        } catch (RuntimeException e) {
            log.warn(
                    "AI preview websocket close failed - chatSessionId: {}",
                    state.validatedSession.chatSessionId(),
                    e);
        }
    }

    private void notifyClientConnected(PreviewSessionState state) {
        if (state.clientReadyNotified || !state.clientSession.isOpen()) {
            return;
        }

        try {
            sendJson(state.clientSession, Map.of(
                    "type", "connected",
                    "data", Map.of("chatSessionId", state.validatedSession.encodedChatSessionId())));
            sendJson(state.clientSession, Map.of(
                    "type", "listening",
                    "data", Map.of("chatSessionId", state.validatedSession.encodedChatSessionId())));
            state.clientReadyNotified = true;
            log.info(
                    "Chat preview websocket connected - chatSessionId: {}",
                    state.validatedSession.chatSessionId());
        } catch (IOException e) {
            log.debug(
                    "Preview websocket ready event send failed - chatSessionId: {}",
                    state.validatedSession.chatSessionId(),
                    e);
        }
    }

    private URI createAiPreviewUri(Long chatSessionId) {
        String baseUrl = aiClientProperties.getBaseUrl()
                .replaceFirst("^http:", "ws:")
                .replaceFirst("^https:", "wss:")
                .replaceAll("/+$", "");
        return URI.create(baseUrl + "/api/v1/chats/" + chatSessionId + "/messages/preview/stream");
    }

    private boolean isSupportedControlMessage(JsonNode root) {
        String type = root.path("type").asText("");
        if ("speech_end".equals(type)) {
            return true;
        }
        if (!"speech_start".equals(type)) {
            return false;
        }

        JsonNode data = root.path("data");
        int sampleRate = data.path("sampleRate").asInt(16000);
        int channelCount = data.path("channelCount").asInt(1);
        String encoding = data.path("encoding").asText("PCM16LE");
        return sampleRate == 16000
                && channelCount == 1
                && "PCM16LE".equals(encoding);
    }

    private void offerPendingTextMessage(PreviewSessionState state, String payload) {
        state.pendingTextMessages.add(payload);
        while (state.pendingTextMessages.size() > MAX_PENDING_TEXT_MESSAGES) {
            state.pendingTextMessages.poll();
        }
    }

    private void offerPendingBinaryMessage(PreviewSessionState state, ByteBuffer payload) {
        state.pendingBinaryMessages.add(payload);
        while (state.pendingBinaryMessages.size() > MAX_PENDING_BINARY_MESSAGES) {
            state.pendingBinaryMessages.poll();
        }
    }

    private PreviewPath parsePath(WebSocketSession session) {
        URI uri = session.getUri();
        if (uri == null) {
            throw new IllegalArgumentException("Missing websocket URI.");
        }
        Matcher matcher = PREVIEW_PATH_PATTERN.matcher(uri.getPath());
        if (!matcher.matches()) {
            throw new IllegalArgumentException("Invalid preview websocket path.");
        }
        return new PreviewPath(Long.parseLong(matcher.group(1)), matcher.group(2));
    }

    private String extractToken(URI uri) {
        if (uri == null || uri.getRawQuery() == null) {
            return null;
        }
        for (String pair : uri.getRawQuery().split("&")) {
            int separator = pair.indexOf('=');
            String key = separator >= 0 ? pair.substring(0, separator) : pair;
            if (!"token".equals(URLDecoder.decode(key, StandardCharsets.UTF_8))) {
                continue;
            }
            String value = separator >= 0 ? pair.substring(separator + 1) : "";
            return URLDecoder.decode(value, StandardCharsets.UTF_8);
        }
        return null;
    }

    private void sendJson(WebSocketSession session, Object payload) throws IOException {
        if (session.isOpen()) {
            session.sendMessage(new TextMessage(objectMapper.writeValueAsString(payload)));
        }
    }

    private void sendError(WebSocketSession session, String code, String message) throws IOException {
        sendJson(session, Map.of(
                "type", "error",
                "data", Map.of(
                        "code", code,
                        "message", message)));
    }

    private void sendErrorQuietly(WebSocketSession session, String code, String message) {
        try {
            sendError(session, code, message);
        } catch (IOException e) {
            log.debug("Preview websocket error event send failed - sessionId: {}", session.getId(), e);
        }
    }

    private record PreviewPath(Long profileId, String encodedChatSessionId) {
    }

    private static class PreviewSessionState {
        private final WebSocketSession clientSession;
        private final ChatPreviewSessionValidator.ValidatedPreviewSession validatedSession;
        private final Queue<String> pendingTextMessages = new ConcurrentLinkedQueue<>();
        private final Queue<ByteBuffer> pendingBinaryMessages = new ConcurrentLinkedQueue<>();
        private final Object sendLock = new Object();
        private volatile WebSocket aiWebSocket;
        private volatile boolean aiClosed;
        private volatile boolean clientReadyNotified;
        private CompletableFuture<Void> sendChain = CompletableFuture.completedFuture(null);

        private PreviewSessionState(
                WebSocketSession clientSession,
                ChatPreviewSessionValidator.ValidatedPreviewSession validatedSession) {
            this.clientSession = clientSession;
            this.validatedSession = validatedSession;
        }
    }

    private class AiPreviewWebSocketListener implements WebSocket.Listener {
        private final PreviewSessionState state;
        private final StringBuilder textBuffer = new StringBuilder();

        private AiPreviewWebSocketListener(PreviewSessionState state) {
            this.state = state;
        }

        @Override
        public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
            if (state.aiWebSocket != webSocket) {
                webSocket.request(1);
                return null;
            }

            textBuffer.append(data);
            if (last) {
                String payload = textBuffer.toString();
                textBuffer.setLength(0);
                forwardPreviewEvent(payload);
            }
            webSocket.request(1);
            return null;
        }

        @Override
        public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
            if (state.aiWebSocket == webSocket) {
                state.aiClosed = true;
            }
            return WebSocket.Listener.super.onClose(webSocket, statusCode, reason);
        }

        @Override
        public void onError(WebSocket webSocket, Throwable error) {
            if (state.aiWebSocket != webSocket) {
                return;
            }

            state.aiClosed = true;
            log.warn(
                    "AI preview websocket error - chatSessionId: {}",
                    state.validatedSession.chatSessionId(),
                    error);
            sendErrorQuietly(
                    state.clientSession,
                    "STREAMING_STT_PROVIDER_ERROR",
                    "Preview is temporarily unavailable.");
        }

        private void forwardPreviewEvent(String payload) {
            try {
                JsonNode root = objectMapper.readTree(payload);
                String type = root.path("type").asText("");
                if ("error".equals(type)) {
                    sendJson(state.clientSession, root);
                    return;
                }
                if (!"stt_preview".equals(type)) {
                    return;
                }
                log.debug(
                        "AI preview event forwarded - chatSessionId: {}, type: {}",
                        state.validatedSession.chatSessionId(),
                        type);
                sendJson(state.clientSession, root);
            } catch (IOException e) {
                log.debug(
                        "AI preview event proxy failed - chatSessionId: {}",
                        state.validatedSession.chatSessionId(),
                        e);
            }
        }
    }
}

package com.samulnori.bbaekkom.domain.chat.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.samulnori.bbaekkom.common.dto.AiApiResponse;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiFinalizeRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiMessageRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiSessionInitRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiFinalizeResponse;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiMessageResponse;
import java.util.concurrent.TimeoutException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;
import reactor.core.publisher.Mono;

@Slf4j
@Component
public class ChatAiHttpClient implements ChatAiClient {

    private static final String INIT_SESSION_URI = "/api/v1/chats/sessions/init";
    private static final String PROCESS_MESSAGE_URI = "/api/v1/chats/{chatSessionId}/messages/process";
    private static final String FINALIZE_SESSION_URI = "/api/v1/chats/{chatSessionId}/finalize";
    private static final String FILE_PART_NAME = "file";
    private static final String IS_INTERRUPTED_PART_NAME = "isInterrupted";
    private static final String SMART_THINGS_PART_NAME = "smartThings";
    private static final String BEDTIME_PART_NAME = "bedtime";
    private static final String DEFAULT_FILE_NAME = "audio.wav";
    private static final String TTS_PROVIDER_ERROR_CODE = "TTS_PROVIDER_ERROR";
    private static final int RATE_LIMIT_STATUS_CODE = 429;
    private static final MediaType DEFAULT_CONTENT_TYPE = MediaType.APPLICATION_OCTET_STREAM;
    private static final ParameterizedTypeReference<AiApiResponse<Void>> VOID_RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {
            };
    private static final ParameterizedTypeReference<AiApiResponse<ChatAiMessageResponse>> MESSAGE_RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {
            };
    private static final ParameterizedTypeReference<AiApiResponse<ChatAiFinalizeResponse>> FINALIZE_RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {
            };

    private final WebClient aiWebClient;
    private final ObjectMapper objectMapper;

    public ChatAiHttpClient(
            @Qualifier("aiWebClient") WebClient aiWebClient,
            ObjectMapper objectMapper) {
        this.aiWebClient = aiWebClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public void initializeSession(ChatAiSessionInitRequest request) {
        try {
            AiApiResponse<Void> response = aiWebClient.post()
                    .uri(INIT_SESSION_URI)
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(request)
                    .retrieve()
                    .bodyToMono(VOID_RESPONSE_TYPE)
                    .block();

            validateResponse(response);
        } catch (RuntimeException e) {
            throw mapException(e, ErrorCode.AI_CHAT_MESSAGE_PROCESSING_FAILED);
        }
    }

    @Override
    public Mono<ChatAiMessageResponse> processMessage(
            Long chatSessionId,
            ChatAiMessageRequest request,
            Boolean isInterrupted) {
        return Mono.defer(() -> {
            MultipartBodyBuilder multipartBodyBuilder = new MultipartBodyBuilder();
            multipartBodyBuilder
                    .part(FILE_PART_NAME, createFileResource(request))
                    .filename(resolveFileName(request.getFileName()))
                    .contentType(resolveContentType(request.getContentType()));
            multipartBodyBuilder.part(IS_INTERRUPTED_PART_NAME, isInterrupted);
            if (request.getSmartThings() != null) {
                multipartBodyBuilder.part(SMART_THINGS_PART_NAME, toJson(request.getSmartThings()));
            }
            if (request.getBedtime() != null) {
                multipartBodyBuilder.part(BEDTIME_PART_NAME, toJson(request.getBedtime()));
            }

            return aiWebClient.post()
                    .uri(PROCESS_MESSAGE_URI, chatSessionId)
                    .contentType(MediaType.MULTIPART_FORM_DATA)
                    .bodyValue(multipartBodyBuilder.build())
                    .retrieve()
                    .bodyToMono(MESSAGE_RESPONSE_TYPE)
                    .map(this::resolveResponse);
        }).onErrorMap(e -> mapException(e, ErrorCode.AI_CHAT_MESSAGE_PROCESSING_FAILED));
    }

    @Override
    public ChatAiFinalizeResponse finalizeSession(Long chatSessionId, ChatAiFinalizeRequest request) {
        try {
            AiApiResponse<ChatAiFinalizeResponse> response = aiWebClient.post()
                    .uri(FINALIZE_SESSION_URI, chatSessionId)
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(request)
                    .retrieve()
                    .bodyToMono(FINALIZE_RESPONSE_TYPE)
                    .block();

            return resolveResponse(response);
        } catch (RuntimeException e) {
            throw mapException(e, ErrorCode.AI_CHAT_SUMMARY_PROCESSING_FAILED);
        }
    }

    private <T> T resolveResponse(AiApiResponse<T> response) {
        if (response == null || !response.isSuccess() || response.getData() == null) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
        return response.getData();
    }

    private void validateResponse(AiApiResponse<Void> response) {
        if (response == null || !response.isSuccess()) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
    }

    private ByteArrayResource createFileResource(ChatAiMessageRequest request) {
        return new ByteArrayResource(request.getFileContent()) {
            @Override
            public String getFilename() {
                return resolveFileName(request.getFileName());
            }
        };
    }

    private String resolveFileName(String fileName) {
        if (fileName == null || fileName.isBlank()) {
            return DEFAULT_FILE_NAME;
        }
        return fileName;
    }

    private MediaType resolveContentType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return DEFAULT_CONTENT_TYPE;
        }
        return MediaType.parseMediaType(contentType);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception e) {
            throw new BbaekkomException(ErrorCode.AI_CHAT_MESSAGE_PROCESSING_FAILED);
        }
    }

    private BbaekkomException mapException(Throwable e, ErrorCode fallbackCode) {
        if (e instanceof BbaekkomException) {
            return (BbaekkomException) e;
        }
        if (e instanceof WebClientResponseException responseException) {
            log.warn(
                    "AI server response error - status: {}, body: {}",
                    responseException.getStatusCode(),
                    responseException.getResponseBodyAsString());
            if (isTtsRateLimitResponse(responseException.getResponseBodyAsString())) {
                return new BbaekkomException(ErrorCode.AI_TTS_RATE_LIMITED);
            }
            return new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
        if (isTimeout(e)) {
            return new BbaekkomException(ErrorCode.AI_SERVER_TIMEOUT);
        }
        if (e instanceof WebClientRequestException) {
            return new BbaekkomException(ErrorCode.AI_SERVER_CONNECTION_FAILED);
        }
        return new BbaekkomException(fallbackCode);
    }

    private boolean isTtsRateLimitResponse(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return false;
        }
        try {
            JsonNode error = objectMapper.readTree(responseBody).path("error");
            String aiErrorCode = error.path("code").asText();
            if (!TTS_PROVIDER_ERROR_CODE.equals(aiErrorCode)) {
                return false;
            }

            JsonNode details = error.path("details");
            int providerStatus = details.path("provider_status").asInt(0);
            if (providerStatus == RATE_LIMIT_STATUS_CODE) {
                return true;
            }

            return containsRateLimitSignal(responseBody);
        } catch (Exception parseException) {
            log.debug("Failed to parse AI error response body.", parseException);
            return false;
        }
    }

    private boolean containsRateLimitSignal(String responseBody) {
        String normalizedBody = responseBody.toLowerCase();
        return normalizedBody.contains("429")
                || normalizedBody.contains("resource exhausted");
    }

    private boolean isTimeout(Throwable e) {
        Throwable current = e;
        while (current != null) {
            if (current instanceof TimeoutException) {
                return true;
            }
            current = current.getCause();
        }
        return false;
    }
}

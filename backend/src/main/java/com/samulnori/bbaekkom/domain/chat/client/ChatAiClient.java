package com.samulnori.bbaekkom.domain.chat.client;

import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiFinalizeRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiMessageRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiSessionInitRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiFinalizeResponse;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiMessageResponse;
import reactor.core.publisher.Mono;

public interface ChatAiClient {

    void initializeSession(ChatAiSessionInitRequest request);

    Mono<ChatAiMessageResponse> processMessage(Long chatSessionId, ChatAiMessageRequest request, Boolean isInterrupted);

    ChatAiFinalizeResponse finalizeSession(Long chatSessionId, ChatAiFinalizeRequest request);
}

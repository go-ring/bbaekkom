package com.samulnori.bbaekkom.config;

import com.samulnori.bbaekkom.domain.chat.preview.ChatPreviewWebSocketHandler;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
@RequiredArgsConstructor
public class ChatPreviewWebSocketConfig implements WebSocketConfigurer {

    private final ChatPreviewWebSocketHandler chatPreviewWebSocketHandler;

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(
                        chatPreviewWebSocketHandler,
                        "/ws/v1/profiles/{profileId}/chats/{chatSessionId}/preview")
                .setAllowedOriginPatterns("*");
    }
}

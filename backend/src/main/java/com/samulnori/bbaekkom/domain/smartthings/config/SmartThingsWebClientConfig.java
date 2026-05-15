package com.samulnori.bbaekkom.domain.smartthings.config;

import io.netty.channel.ChannelOption;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.reactive.ReactorClientHttpConnector;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.netty.http.client.HttpClient;

@Configuration
@RequiredArgsConstructor
@EnableConfigurationProperties(SmartThingsProperties.class)
public class SmartThingsWebClientConfig {

    private final SmartThingsProperties properties;

    @Bean
    public WebClient smartThingsWebClient() {
        return WebClient.builder()
                .baseUrl(properties.getApiBaseUrl())
                .clientConnector(clientConnector())
                .build();
    }

    @Bean
    public WebClient smartThingsTokenWebClient() {
        return WebClient.builder()
                .clientConnector(clientConnector())
                .build();
    }

    private ReactorClientHttpConnector clientConnector() {
        HttpClient httpClient = HttpClient.create()
                .option(ChannelOption.CONNECT_TIMEOUT_MILLIS, properties.getConnectTimeoutMs())
                .responseTimeout(Duration.ofMillis(properties.getResponseTimeoutMs()));

        return new ReactorClientHttpConnector(httpClient);
    }
}

package com.samulnori.bbaekkom.domain.chat.client.dto.response;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@JsonIgnoreProperties(ignoreUnknown = true)
@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY)
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class ChatAiMessageMetricsResponse {

    @JsonProperty("llm_latency_ms")
    private Integer llmLatencyMs;

    @JsonProperty("stt_latency_ms")
    private Integer sttLatencyMs;

    @JsonProperty("tts_latency_ms")
    private Integer ttsLatencyMs;

    @JsonProperty("prompt_tokens")
    private Integer promptTokens;

    @JsonProperty("completion_tokens")
    private Integer completionTokens;

    private String model;

    @JsonProperty("tts_model")
    private String ttsModel;

    public Integer getLatencyMs() {
        return llmLatencyMs;
    }
}

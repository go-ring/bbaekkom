package com.samulnori.bbaekkom.domain.report.client;

import com.samulnori.bbaekkom.common.dto.AiApiResponse;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.domain.report.client.dto.request.ReportAiGenerateRequest;
import com.samulnori.bbaekkom.domain.report.client.dto.response.ReportAiGenerateResponse;
import java.util.concurrent.TimeoutException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.reactive.function.client.WebClientRequestException;
import org.springframework.web.reactive.function.client.WebClientResponseException;

@Slf4j
@Component
public class ReportAiHttpClient implements ReportAiClient {

    private static final String REPORT_GENERATE_URI = "/api/v1/report/generate";
    private static final ParameterizedTypeReference<AiApiResponse<ReportAiGenerateResponse>> RESPONSE_TYPE =
            new ParameterizedTypeReference<>() {
            };

    private final WebClient aiWebClient;

    public ReportAiHttpClient(@Qualifier("aiWebClient") WebClient aiWebClient) {
        this.aiWebClient = aiWebClient;
    }

    @Override
    public ReportAiGenerateResponse generateReport(ReportAiGenerateRequest request) {
        try {
            AiApiResponse<ReportAiGenerateResponse> response = aiWebClient.post()
                    .uri(REPORT_GENERATE_URI)
                    .contentType(MediaType.APPLICATION_JSON)
                    .bodyValue(request)
                    .retrieve()
                    .bodyToMono(RESPONSE_TYPE)
                    .block();

            return resolveResponse(response);
        } catch (RuntimeException e) {
            throw mapException(e);
        }
    }

    private ReportAiGenerateResponse resolveResponse(AiApiResponse<ReportAiGenerateResponse> response) {
        if (response == null || !response.isSuccess() || response.getData() == null) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
        return response.getData();
    }

    private BbaekkomException mapException(Throwable e) {
        if (e instanceof BbaekkomException bbaekkomException) {
            return bbaekkomException;
        }
        if (e instanceof WebClientResponseException responseException) {
            log.warn(
                    "AI report generation response error - status: {}, body: {}",
                    responseException.getStatusCode(),
                    responseException.getResponseBodyAsString());
            return new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
        if (isTimeout(e)) {
            return new BbaekkomException(ErrorCode.AI_SERVER_TIMEOUT);
        }
        if (e instanceof WebClientRequestException) {
            return new BbaekkomException(ErrorCode.AI_SERVER_CONNECTION_FAILED);
        }
        return new BbaekkomException(ErrorCode.AI_REPORT_GENERATION_FAILED);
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

package com.samulnori.bbaekkom.domain.report.client;

import com.samulnori.bbaekkom.domain.report.client.dto.request.ReportAiGenerateRequest;
import com.samulnori.bbaekkom.domain.report.client.dto.response.ReportAiGenerateResponse;

public interface ReportAiClient {

    ReportAiGenerateResponse generateReport(ReportAiGenerateRequest request);
}

package com.samulnori.bbaekkom.domain.report.dto;

import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReportGuideContentDto {
    private String observation;
    private List<GuideItemDto> guides;

    @Getter
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class GuideItemDto {
        private Integer step;
        private String title;
        private String action;
        private List<String> details;
    }
}

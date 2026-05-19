package com.samulnori.bbaekkom.domain.chat.client.dto.request;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Builder;
import lombok.Getter;

@Getter
@Builder
public class ChatAiBedtimeContextRequest {

    private final boolean configured;
    private final String time;
    @JsonProperty("is_after_bedtime")
    private final boolean afterBedtime;
    @JsonProperty("minutes_until_bedtime")
    private final Integer minutesUntilBedtime;
}

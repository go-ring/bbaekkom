package com.samulnori.bbaekkom.domain.chat.dto.response;

import com.samulnori.bbaekkom.domain.character.dto.response.CharacterRenderResourceResponse;
import lombok.Builder;
import lombok.Getter;


@Getter
@Builder
public class ChatCreateResponse {

    private final String chatSessionId;
    private final CharacterRenderResourceResponse character;
    private final ChatSmartThingsReadinessResponse smartThings;
}

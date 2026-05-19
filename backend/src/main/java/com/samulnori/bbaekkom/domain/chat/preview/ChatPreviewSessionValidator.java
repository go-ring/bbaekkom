package com.samulnori.bbaekkom.domain.chat.preview;

import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.security.JwtProvider;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.common.util.SqidsUtils;
import com.samulnori.bbaekkom.domain.chat.entity.ChatSession;
import java.time.LocalDateTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class ChatPreviewSessionValidator {

    private final JwtProvider jwtProvider;
    private final SqidsUtils sqidsUtils;
    private final OwnershipValidator ownershipValidator;

    @Transactional(readOnly = true)
    public ValidatedPreviewSession validate(Long profileId, String encodedChatSessionId, String token) {
        if (token == null || token.isBlank()) {
            throw new BbaekkomException(ErrorCode.UNAUTHORIZED);
        }

        jwtProvider.validateToken(token);
        Long userId = jwtProvider.extractUserId(token);
        Long chatSessionId = sqidsUtils.decode(encodedChatSessionId);
        if (chatSessionId == null) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_NOT_FOUND);
        }

        ChatSession chatSession = ownershipValidator.validateChatSessionOwnerInProfile(
                profileId,
                chatSessionId,
                userId);

        if (!Boolean.TRUE.equals(chatSession.getIsActive()) || chatSession.isTimerExpired(LocalDateTime.now())) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_ALREADY_ENDED);
        }

        return new ValidatedPreviewSession(chatSessionId, encodedChatSessionId);
    }

    public record ValidatedPreviewSession(Long chatSessionId, String encodedChatSessionId) {
    }
}

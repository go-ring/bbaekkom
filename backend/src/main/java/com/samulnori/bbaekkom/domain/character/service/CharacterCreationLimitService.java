package com.samulnori.bbaekkom.domain.character.service;

import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterCreationLimitResponse;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class CharacterCreationLimitService {

    private static final String KEY_PREFIX = "character:create:daily:";
    private static final ZoneId RESET_ZONE_ID = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter DATE_KEY_FORMATTER = DateTimeFormatter.BASIC_ISO_DATE;
    private static final RedisScript<Long> RESERVE_SCRIPT = RedisScript.of("""
            local current = redis.call('INCR', KEYS[1])
            redis.call('EXPIRE', KEYS[1], ARGV[1])
            if current > tonumber(ARGV[2]) then
                local rolledBack = redis.call('DECR', KEYS[1])
                if rolledBack <= 0 then
                    redis.call('DEL', KEYS[1])
                end
                return -1
            end
            return current
            """, Long.class);

    private final RedisTemplate<String, String> redisTemplate;
    private final OwnershipValidator ownershipValidator;

    @Value("${character.creation.daily-limit:3}")
    private int dailyLimit;

    public CharacterCreationLimitResponse getCreationLimit(Long currentUserId, Long profileId) {
        ownershipValidator.validateProfileOwner(profileId, currentUserId);

        ResetWindow resetWindow = getResetWindow();
        long usedCount = getUsedCount(currentUserId, resetWindow);

        return CharacterCreationLimitResponse.of(dailyLimit, usedCount, resetWindow.resetAt());
    }

    public CharacterCreationReservation reserveCreationSlot(Long currentUserId) {
        ResetWindow resetWindow = getResetWindow();
        String key = createKey(currentUserId, resetWindow);

        Long usedCount = redisTemplate.execute(
                RESERVE_SCRIPT,
                List.of(key),
                String.valueOf(resetWindow.ttl().toSeconds()),
                String.valueOf(dailyLimit));

        if (usedCount != null && usedCount > 0) {
            log.debug(
                    "Character creation slot reserved - userId={}, key={}, usedCount={}, dailyLimit={}",
                    currentUserId,
                    key,
                    usedCount,
                    dailyLimit);
            return new CharacterCreationReservation(key);
        }

        throw new BbaekkomException(ErrorCode.CHARACTER_DAILY_LIMIT_EXCEEDED);
    }

    public void rollbackCreationSlot(CharacterCreationReservation reservation) {
        rollbackCreationSlot(reservation.key());
    }

    private void rollbackCreationSlot(String key) {
        Long usedCount = redisTemplate.opsForValue().decrement(key);
        if (usedCount != null && usedCount <= 0) {
            redisTemplate.delete(key);
        }

        log.debug(
                "Character creation slot rolled back - key={}, usedCount={}",
                key,
                usedCount);
    }

    private long getUsedCount(Long userId, ResetWindow resetWindow) {
        String value = redisTemplate.opsForValue().get(createKey(userId, resetWindow));
        if (value == null || value.isBlank()) {
            return 0;
        }
        return Long.parseLong(value);
    }

    private ResetWindow getResetWindow() {
        ZonedDateTime now = ZonedDateTime.now(RESET_ZONE_ID);
        ZonedDateTime resetAt = now.toLocalDate().plusDays(1).atStartOfDay(RESET_ZONE_ID);

        return new ResetWindow(
                now.format(DATE_KEY_FORMATTER),
                resetAt.toOffsetDateTime(),
                Duration.between(now, resetAt));
    }

    private String createKey(Long userId, ResetWindow resetWindow) {
        return KEY_PREFIX + userId + ":" + resetWindow.dateKey();
    }

    private record ResetWindow(
            String dateKey,
            OffsetDateTime resetAt,
            Duration ttl) {
    }

    public record CharacterCreationReservation(String key) {
    }
}

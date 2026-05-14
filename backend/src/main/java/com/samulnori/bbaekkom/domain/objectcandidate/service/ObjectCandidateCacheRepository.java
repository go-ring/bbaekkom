package com.samulnori.bbaekkom.domain.objectcandidate.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.domain.objectcandidate.cache.ObjectCandidateCacheValue;
import java.time.Duration;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class ObjectCandidateCacheRepository {

    private static final String KEY_PREFIX = "object:candidate:";

    private final RedisTemplate<String, String> redisTemplate;
    private final ObjectMapper objectMapper;

    public void save(ObjectCandidateCacheValue cacheValue, Duration ttl) {
        String key = createKey(cacheValue.getProfileId(), cacheValue.getCandidateId());
        try {
            redisTemplate.opsForValue().set(
                    key,
                    objectMapper.writeValueAsString(cacheValue),
                    ttl);
            log.debug(
                    "Object candidate cache saved - key={}, profileId={}, candidateId={}, objectName={}, ttlSeconds={}, expiresAt={}",
                    key,
                    cacheValue.getProfileId(),
                    cacheValue.getCandidateId(),
                    cacheValue.getObjectName(),
                    ttl.toSeconds(),
                    cacheValue.getExpiresAt());
        } catch (JsonProcessingException e) {
            log.warn("Object candidate cache serialization failed - key={}", key, e);
            throw new BbaekkomException(ErrorCode.OBJECT_CANDIDATE_STORAGE_FAILED);
        } catch (RuntimeException e) {
            log.warn("Object candidate cache save failed - key={}", key, e);
            throw new BbaekkomException(ErrorCode.OBJECT_CANDIDATE_STORAGE_FAILED);
        }
    }

    public Optional<ObjectCandidateCacheValue> findByProfileIdAndCandidateId(Long profileId, String candidateId) {
        String key = createKey(profileId, candidateId);
        try {
            String value = redisTemplate.opsForValue().get(key);
            if (value == null || value.isBlank()) {
                log.debug(
                        "Object candidate cache miss - key={}, profileId={}, candidateId={}",
                        key,
                        profileId,
                        candidateId);
                return Optional.empty();
            }
            ObjectCandidateCacheValue cacheValue = objectMapper.readValue(value, ObjectCandidateCacheValue.class);
            log.debug(
                    "Object candidate cache hit - key={}, profileId={}, candidateId={}, objectName={}, expiresAt={}",
                    key,
                    profileId,
                    candidateId,
                    cacheValue.getObjectName(),
                    cacheValue.getExpiresAt());
            return Optional.of(cacheValue);
        } catch (JsonProcessingException e) {
            log.warn("Object candidate cache deserialization failed - key={}", key, e);
            throw new BbaekkomException(ErrorCode.OBJECT_CANDIDATE_STORAGE_FAILED);
        } catch (RuntimeException e) {
            log.warn("Object candidate cache find failed - key={}", key, e);
            throw new BbaekkomException(ErrorCode.OBJECT_CANDIDATE_STORAGE_FAILED);
        }
    }

    public void delete(Long profileId, String candidateId) {
        String key = createKey(profileId, candidateId);
        try {
            Boolean deleted = redisTemplate.delete(key);
            log.debug(
                    "Object candidate cache delete requested - key={}, profileId={}, candidateId={}, deleted={}",
                    key,
                    profileId,
                    candidateId,
                    deleted);
        } catch (RuntimeException e) {
            log.warn("Object candidate cache delete failed - key={}", key, e);
            throw new BbaekkomException(ErrorCode.OBJECT_CANDIDATE_STORAGE_FAILED);
        }
    }

    private String createKey(Long profileId, String candidateId) {
        return KEY_PREFIX + profileId + ":" + candidateId;
    }
}

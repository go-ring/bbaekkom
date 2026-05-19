package com.samulnori.bbaekkom.domain.objectcandidate.service;

import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.domain.objectcandidate.client.ObjectCandidateAiClient;
import com.samulnori.bbaekkom.domain.objectcandidate.client.dto.request.ObjectCandidateAiRequest;
import com.samulnori.bbaekkom.domain.objectcandidate.client.dto.response.ObjectCandidateAiBoundingBoxResponse;
import com.samulnori.bbaekkom.domain.objectcandidate.client.dto.response.ObjectCandidateAiCandidateResponse;
import com.samulnori.bbaekkom.domain.objectcandidate.client.dto.response.ObjectCandidateAiImageResponse;
import com.samulnori.bbaekkom.domain.objectcandidate.client.dto.response.ObjectCandidateAiResponse;
import com.samulnori.bbaekkom.domain.objectcandidate.cache.ObjectCandidateCacheValue;
import com.samulnori.bbaekkom.domain.objectcandidate.dto.request.ObjectCandidateCheckRequest;
import com.samulnori.bbaekkom.domain.objectcandidate.dto.response.ObjectCandidateBoundingBoxResponse;
import com.samulnori.bbaekkom.domain.objectcandidate.dto.response.ObjectCandidateCheckResponse;
import com.samulnori.bbaekkom.domain.objectcandidate.dto.response.ObjectCandidateResponse;
import java.io.IOException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
@Slf4j
public class ObjectCandidateService {

    private static final Duration CANDIDATE_TTL = Duration.ofMinutes(30);
    private static final String S3_KEY_PREFIX = "temp/object-candidates";
    private static final Set<String> SUPPORTED_IMAGE_CONTENT_TYPES = Set.of(
            "image/jpeg",
            "image/jpg",
            "image/png",
            "image/webp");

    private final OwnershipValidator ownershipValidator;
    private final ObjectCandidateAiClient objectCandidateAiClient;
    private final ObjectCandidateS3Storage objectCandidateS3Storage;
    private final ObjectCandidateCacheRepository objectCandidateCacheRepository;

    public ObjectCandidateCheckResponse checkObjectCandidate(
            Long currentUserId,
            Long profileId,
            ObjectCandidateCheckRequest request) {
        long startedAt = System.currentTimeMillis();
        ownershipValidator.validateProfileOwner(profileId, currentUserId);

        MultipartFile image = request.getImage();
        validateImage(image);
        log.debug(
                "Object candidate detection started - profileId={}, fileName={}, contentType={}, imageBytes={}",
                profileId,
                image.getOriginalFilename(),
                image.getContentType(),
                image.getSize());

        ObjectCandidateAiResponse aiResponse = objectCandidateAiClient.extractObjectCandidate(
                ObjectCandidateAiRequest.builder()
                        .fileContent(readImageBytes(image))
                        .fileName(image.getOriginalFilename())
                        .contentType(image.getContentType())
                        .build());
        log.debug(
                "Object candidate AI response received - profileId={}, candidates={}, imageSize={}x{}, originalImageSize={}x{}",
                profileId,
                aiResponse == null || aiResponse.getCandidates() == null ? null : aiResponse.getCandidates().size(),
                aiResponse == null ? null : aiResponse.getImageWidth(),
                aiResponse == null ? null : aiResponse.getImageHeight(),
                aiResponse == null ? null : aiResponse.getOriginalImageWidth(),
                aiResponse == null ? null : aiResponse.getOriginalImageHeight());

        ObjectCandidateAiCandidateResponse aiCandidate = selectCandidate(aiResponse);
        if (aiCandidate == null) {
            log.debug(
                    "Object candidate not found - profileId={}, elapsedMs={}",
                    profileId,
                    System.currentTimeMillis() - startedAt);
            return ObjectCandidateCheckResponse.empty(profileId);
        }

        validateAiCandidate(aiCandidate);

        String candidateId = UUID.randomUUID().toString();
        String s3Key = createS3Key(profileId, candidateId);
        ObjectCandidateAiImageResponse cutoutImage = aiCandidate.getCutoutImage();
        log.debug(
                "Object candidate selected - profileId={}, candidateId={}, objectName={}, confidence={}, s3Key={}",
                profileId,
                candidateId,
                aiCandidate.getObjectName(),
                aiCandidate.getConfidence(),
                s3Key);

        objectCandidateS3Storage.uploadBase64Image(
                s3Key,
                cutoutImage.getBase64(),
                cutoutImage.getContentType());
        log.debug(
                "Object candidate cutout uploaded - profileId={}, candidateId={}, contentType={}, s3Key={}",
                profileId,
                candidateId,
                cutoutImage.getContentType(),
                s3Key);

        try {
            ObjectCandidateResponse candidateResponse = createCandidateResponse(
                    candidateId,
                    aiResponse,
                    aiCandidate,
                    objectCandidateS3Storage.generatePreviewUrl(s3Key, CANDIDATE_TTL));

            cacheCandidate(profileId, s3Key, candidateResponse);

            log.debug(
                    "Object candidate detection completed - profileId={}, candidateId={}, objectName={}, elapsedMs={}",
                    profileId,
                    candidateId,
                    candidateResponse.getObjectName(),
                    System.currentTimeMillis() - startedAt);

            return ObjectCandidateCheckResponse.builder()
                    .profileId(profileId)
                    .candidate(candidateResponse)
                    .build();
        } catch (BbaekkomException e) {
            log.warn(
                    "Object candidate detection failed after cutout upload - profileId={}, candidateId={}, s3Key={}",
                    profileId,
                    candidateId,
                    s3Key,
                    e);
            objectCandidateS3Storage.deleteQuietly(s3Key);
            throw e;
        }
    }

    private void validateImage(MultipartFile image) {
        if (image == null || image.isEmpty()) {
            throw new BbaekkomException(ErrorCode.OBJECT_IMAGE_FILE_REQUIRED);
        }

        String contentType = normalizeContentType(image.getContentType());
        if (!SUPPORTED_IMAGE_CONTENT_TYPES.contains(contentType)) {
            throw new BbaekkomException(ErrorCode.UNSUPPORTED_OBJECT_IMAGE_CONTENT_TYPE);
        }
    }

    private byte[] readImageBytes(MultipartFile image) {
        try {
            return image.getBytes();
        } catch (IOException e) {
            throw new BbaekkomException(ErrorCode.OBJECT_IMAGE_FILE_READ_FAILED);
        }
    }

    private ObjectCandidateAiCandidateResponse selectCandidate(ObjectCandidateAiResponse aiResponse) {
        if (aiResponse == null) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }

        List<ObjectCandidateAiCandidateResponse> candidates = aiResponse.getCandidates();
        if (candidates == null || candidates.isEmpty()) {
            return null;
        }

        validateAiResponse(aiResponse);
        return candidates.get(0);
    }

    private void validateAiResponse(ObjectCandidateAiResponse aiResponse) {
        if (isNotPositive(aiResponse.getImageWidth())
                || isNotPositive(aiResponse.getImageHeight())
                || isNotPositive(aiResponse.getOriginalImageWidth())
                || isNotPositive(aiResponse.getOriginalImageHeight())) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
    }

    private void validateAiCandidate(ObjectCandidateAiCandidateResponse aiCandidate) {
        ObjectCandidateAiImageResponse cutoutImage = aiCandidate.getCutoutImage();
        if (cutoutImage == null
                || cutoutImage.getBase64() == null
                || cutoutImage.getBase64().isBlank()
                || aiCandidate.getObjectName() == null
                || aiCandidate.getObjectName().isBlank()
                || hasInvalidConfidence(aiCandidate.getConfidence())
                || hasInvalidBoundingBox(aiCandidate.getBoundingBox())
                || hasInvalidBoundingBox(aiCandidate.getOriginalBoundingBox())) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
    }

    private boolean hasInvalidConfidence(Double confidence) {
        return confidence == null || confidence < 0 || confidence > 1;
    }

    private boolean hasInvalidBoundingBox(ObjectCandidateAiBoundingBoxResponse boundingBox) {
        return boundingBox == null
                || boundingBox.getX() == null
                || boundingBox.getY() == null
                || boundingBox.getWidth() == null
                || boundingBox.getHeight() == null
                || boundingBox.getX() < 0
                || boundingBox.getY() < 0
                || isNotPositive(boundingBox.getWidth())
                || isNotPositive(boundingBox.getHeight());
    }

    private boolean isNotPositive(Integer value) {
        return value == null || value <= 0;
    }

    private ObjectCandidateResponse createCandidateResponse(
            String candidateId,
            ObjectCandidateAiResponse aiResponse,
            ObjectCandidateAiCandidateResponse aiCandidate,
            String previewImageUrl) {
        return ObjectCandidateResponse.builder()
                .candidateId(candidateId)
                .objectName(aiCandidate.getObjectName())
                .confidence(aiCandidate.getConfidence())
                .previewImageUrl(previewImageUrl)
                .imageWidth(aiResponse.getImageWidth())
                .imageHeight(aiResponse.getImageHeight())
                .originalImageWidth(aiResponse.getOriginalImageWidth())
                .originalImageHeight(aiResponse.getOriginalImageHeight())
                .boundingBox(ObjectCandidateBoundingBoxResponse.from(aiCandidate.getBoundingBox()))
                .originalBoundingBox(ObjectCandidateBoundingBoxResponse.from(aiCandidate.getOriginalBoundingBox()))
                .expiresInSeconds(CANDIDATE_TTL.toSeconds())
                .build();
    }

    private void cacheCandidate(Long profileId, String s3Key, ObjectCandidateResponse candidateResponse) {
        LocalDateTime now = LocalDateTime.now();
        objectCandidateCacheRepository.save(
                ObjectCandidateCacheValue.builder()
                        .profileId(profileId)
                        .candidateId(candidateResponse.getCandidateId())
                        .objectName(candidateResponse.getObjectName())
                        .confidence(candidateResponse.getConfidence())
                        .imageWidth(candidateResponse.getImageWidth())
                        .imageHeight(candidateResponse.getImageHeight())
                        .originalImageWidth(candidateResponse.getOriginalImageWidth())
                        .originalImageHeight(candidateResponse.getOriginalImageHeight())
                        .boundingBox(candidateResponse.getBoundingBox())
                        .originalBoundingBox(candidateResponse.getOriginalBoundingBox())
                        .cutoutImageS3Key(s3Key)
                        .createdAt(now)
                        .expiresAt(now.plus(CANDIDATE_TTL))
                        .build(),
                CANDIDATE_TTL);
    }

    private String createS3Key(Long profileId, String candidateId) {
        return S3_KEY_PREFIX + "/" + profileId + "/" + candidateId + ".png";
    }

    private String normalizeContentType(String contentType) {
        if (contentType == null) {
            return "";
        }
        return contentType.split(";", 2)[0].trim().toLowerCase();
    }
}

package com.samulnori.bbaekkom.domain.character.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.samulnori.bbaekkom.common.enums.Emotion;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.domain.character.client.CharacterAiClient;
import com.samulnori.bbaekkom.domain.character.client.dto.request.CharacterAiGenerateRequest;
import com.samulnori.bbaekkom.domain.character.client.dto.request.CharacterAiPersonalityRequest;
import com.samulnori.bbaekkom.domain.character.client.dto.response.CharacterAiFacePositionResponse;
import com.samulnori.bbaekkom.domain.character.client.dto.response.CharacterAiGenerateResponse;
import com.samulnori.bbaekkom.domain.character.client.dto.response.CharacterAiImageResponse;
import com.samulnori.bbaekkom.domain.character.client.dto.response.CharacterAiMetadataResponse;
import com.samulnori.bbaekkom.domain.character.client.dto.response.CharacterAiPersonalityResponse;
import com.samulnori.bbaekkom.domain.character.dto.request.CharacterCreateConfirmRequest;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterCreateConfirmResponse;
import com.samulnori.bbaekkom.domain.character.entity.Character;
import com.samulnori.bbaekkom.domain.character.entity.Face;
import com.samulnori.bbaekkom.domain.character.entity.FaceStyle;
import com.samulnori.bbaekkom.domain.character.entity.Personality;
import com.samulnori.bbaekkom.domain.character.repository.CharacterRepository;
import com.samulnori.bbaekkom.domain.character.repository.FaceRepository;
import com.samulnori.bbaekkom.domain.character.repository.FaceStyleRepository;
import com.samulnori.bbaekkom.domain.character.repository.PersonalityRepository;
import com.samulnori.bbaekkom.domain.objectcandidate.cache.ObjectCandidateCacheValue;
import com.samulnori.bbaekkom.domain.objectcandidate.service.ObjectCandidateCacheRepository;
import com.samulnori.bbaekkom.domain.objectcandidate.service.ObjectCandidateS3Storage;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class CharacterCreateService {

    private static final Emotion DEFAULT_EMOTION = Emotion.HAPPY;
    private static final String CHARACTER_IMAGE_PREFIX = "characters";
    private static final String DEFAULT_CUTOUT_FILE_NAME = "cutout-image.png";
    private static final String DEFAULT_CUTOUT_CONTENT_TYPE = "image/png";
    private static final String DEFAULT_THUMBNAIL_CONTENT_TYPE = "image/png";

    private final OwnershipValidator ownershipValidator;
    private final PersonalityRepository personalityRepository;
    private final FaceStyleRepository faceStyleRepository;
    private final FaceRepository faceRepository;
    private final CharacterRepository characterRepository;
    private final ObjectCandidateCacheRepository objectCandidateCacheRepository;
    private final ObjectCandidateS3Storage objectCandidateS3Storage;
    private final CharacterAiClient characterAiClient;
    private final CharacterImageStorage characterImageStorage;
    private final CharacterThumbnailComposer characterThumbnailComposer;
    private final CharacterCreationLimitService characterCreationLimitService;
    private final ObjectMapper objectMapper;

    public CharacterCreateConfirmResponse confirmCharacterCreation(
            Long currentUserId,
            Long profileId,
            CharacterCreateConfirmRequest request) {
        long startedAt = System.currentTimeMillis();
        String candidateId = request.getCandidateId();
        String stage = "start";
        CharacterCreationLimitService.CharacterCreationReservation creationReservation = null;
        boolean characterSaved = false;
        try {
            log.debug(
                    "Character creation confirm started - profileId={}, candidateId={}",
                    profileId,
                    candidateId);

            stage = "validate_profile_owner";
            Profile profile = ownershipValidator.validateProfileOwner(profileId, currentUserId);

            stage = "reserve_creation_slot";
            creationReservation = characterCreationLimitService.reserveCreationSlot(currentUserId);

            stage = "find_object_candidate";
            ObjectCandidateCacheValue candidate = findObjectCandidate(profileId, candidateId);
            log.debug(
                    "Character creation candidate loaded - profileId={}, candidateId={}, objectName={}, confidence={}, cutoutS3Key={}, createdAt={}, expiresAt={}",
                    profileId,
                    candidateId,
                    candidate.getObjectName(),
                    candidate.getConfidence(),
                    candidate.getCutoutImageS3Key(),
                    candidate.getCreatedAt(),
                    candidate.getExpiresAt());

            stage = "download_cutout_image";
            byte[] cutoutImageBytes = objectCandidateS3Storage.downloadImage(candidate.getCutoutImageS3Key());
            log.debug(
                    "Character creation cutout downloaded - profileId={}, candidateId={}, cutoutBytes={}",
                    profileId,
                    candidateId,
                    cutoutImageBytes.length);

            stage = "generate_character_ai";
            CharacterAiGenerateResponse aiResponse = generateCharacter(candidate, cutoutImageBytes);

            stage = "validate_ai_response";
            validateAiResponse(aiResponse);
            log.debug(
                    "Character creation AI response validated - profileId={}, candidateId={}, objectName={}, personalityId={}, voiceType={}, imageSize={}x{}, faceParts={}",
                    profileId,
                    candidateId,
                    aiResponse.getCharacter().getObjectName(),
                    aiResponse.getCharacter().getPersonality().getPersonalityId(),
                    aiResponse.getCharacter().getVoiceType(),
                    aiResponse.getImage().getWidth(),
                    aiResponse.getImage().getHeight(),
                    aiResponse.getFacePosition().getParts().keySet());

            CharacterAiMetadataResponse aiCharacter = aiResponse.getCharacter();

            stage = "find_face_style";
            FaceStyle faceStyle = findFaceStyle(aiCharacter.getPersonality().getPersonalityId());
            log.debug(
                    "Character creation face style loaded - profileId={}, candidateId={}, faceStyleId={}, personalityId={}",
                    profileId,
                    candidateId,
                    faceStyle.getId(),
                    aiCharacter.getPersonality().getPersonalityId());

            stage = "find_default_face";
            Face defaultFace = findDefaultFace(faceStyle);
            log.debug(
                    "Character creation default face loaded - profileId={}, candidateId={}, faceId={}, emotion={}",
                    profileId,
                    candidateId,
                    defaultFace.getId(),
                    DEFAULT_EMOTION);

            stage = "parse_face_part_metadata";
            JsonNode partMetadata = parsePartMetadata(defaultFace);

            stage = "store_generated_images";
            StoredCharacterImages storedImages = storeGeneratedImages(profileId, aiResponse, defaultFace, partMetadata);
            log.debug(
                    "Character creation images stored - profileId={}, candidateId={}, baseImageUrlPresent={}, thumbnailImageUrlPresent={}",
                    profileId,
                    candidateId,
                    !isBlank(storedImages.baseImageUrl()),
                    !isBlank(storedImages.thumbnailImageUrl()));

            stage = "save_character";
            Character character = saveCharacter(profile, faceStyle, aiResponse, storedImages);
            characterSaved = true;
            log.debug(
                    "Character creation entity saved - profileId={}, candidateId={}, characterId={}, objectName={}",
                    profileId,
                    candidateId,
                    character.getId(),
                    character.getObjectName());

            stage = "build_response";
            CharacterCreateConfirmResponse response = CharacterCreateConfirmResponse.of(
                    character,
                    defaultFace,
                    partMetadata,
                    aiResponse.getFacePosition(),
                    DEFAULT_EMOTION);

            stage = "delete_object_candidate_cache";
            objectCandidateCacheRepository.delete(profileId, candidateId);

            log.debug(
                    "Character creation confirm completed - profileId={}, candidateId={}, characterId={}, elapsedMs={}",
                    profileId,
                    candidateId,
                    character.getId(),
                    System.currentTimeMillis() - startedAt);
            return response;
        } catch (RuntimeException e) {
            if (creationReservation != null && !characterSaved) {
                try {
                    characterCreationLimitService.rollbackCreationSlot(creationReservation);
                } catch (RuntimeException rollbackException) {
                    log.warn(
                            "Character creation slot rollback failed - profileId={}, candidateId={}",
                            profileId,
                            candidateId,
                            rollbackException);
                }
            }
            log.warn(
                    "Character creation confirm failed - profileId={}, candidateId={}, stage={}, elapsedMs={}",
                    profileId,
                    candidateId,
                    stage,
                    System.currentTimeMillis() - startedAt,
                    e);
            throw e;
        }
    }

    private ObjectCandidateCacheValue findObjectCandidate(Long profileId, String candidateId) {
        return objectCandidateCacheRepository
                .findByProfileIdAndCandidateId(profileId, candidateId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.OBJECT_CANDIDATE_NOT_FOUND));
    }

    private CharacterAiGenerateResponse generateCharacter(
            ObjectCandidateCacheValue candidate,
            byte[] cutoutImageBytes) {
        List<Personality> personalities = personalityRepository.findAllByOrderByIdAsc();
        if (personalities.isEmpty()) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }

        log.debug(
                "Character generation AI request started - objectName={}, cutoutBytes={}, availablePersonalities={}",
                candidate.getObjectName(),
                cutoutImageBytes.length,
                personalities.size());
        CharacterAiGenerateResponse response = characterAiClient.generateCharacter(CharacterAiGenerateRequest.builder()
                .imageContent(cutoutImageBytes)
                .fileName(DEFAULT_CUTOUT_FILE_NAME)
                .contentType(DEFAULT_CUTOUT_CONTENT_TYPE)
                .objectName(candidate.getObjectName())
                .availablePersonalities(personalities.stream()
                        .map(CharacterAiPersonalityRequest::from)
                        .toList())
                .build());
        log.debug(
                "Character generation AI request completed - objectName={}, responsePresent={}",
                candidate.getObjectName(),
                response != null);
        return response;
    }

    private FaceStyle findFaceStyle(Long personalityId) {
        return faceStyleRepository.findFirstByPersonalityIdOrderByIdAsc(personalityId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.FACE_STYLE_NOT_FOUND));
    }

    private Face findDefaultFace(FaceStyle faceStyle) {
        return faceRepository.findByFaceStyleIdAndEmotion(faceStyle.getId(), DEFAULT_EMOTION)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.FACE_ASSET_NOT_FOUND));
    }

    private StoredCharacterImages storeGeneratedImages(
            Long profileId,
            CharacterAiGenerateResponse aiResponse,
            Face defaultFace,
            JsonNode partMetadata) {
        String resourceId = UUID.randomUUID().toString();
        CharacterAiImageResponse aiImage = aiResponse.getImage();
        String baseImageKey = createCharacterImageKey(profileId, resourceId, "base.png");
        String thumbnailImageKey = createCharacterImageKey(profileId, resourceId, "thumbnail.png");
        byte[] baseImageBytes = decodeBase64(aiImage.getBase64());
        log.debug(
                "Character image storage started - profileId={}, resourceId={}, imageMimeType={}, imageBytes={}",
                profileId,
                resourceId,
                aiImage.getMimeType(),
                baseImageBytes.length);

        try {
            String baseImageUrl = characterImageStorage.uploadImageBytes(
                    baseImageKey,
                    baseImageBytes,
                    aiImage.getMimeType());
            log.debug(
                    "Character base image uploaded - profileId={}, resourceId={}, key={}",
                    profileId,
                    resourceId,
                    baseImageKey);
            byte[] thumbnailBytes = characterThumbnailComposer.compose(
                    baseImageBytes,
                    aiResponse.getFacePosition(),
                    defaultFace,
                    partMetadata);
            String thumbnailImageUrl = characterImageStorage.uploadImageBytes(
                    thumbnailImageKey,
                    thumbnailBytes,
                    DEFAULT_THUMBNAIL_CONTENT_TYPE);
            log.debug(
                    "Character thumbnail image uploaded - profileId={}, resourceId={}, key={}, thumbnailBytes={}",
                    profileId,
                    resourceId,
                    thumbnailImageKey,
                    thumbnailBytes.length);
            return new StoredCharacterImages(baseImageUrl, thumbnailImageUrl);
        } catch (RuntimeException e) {
            log.warn(
                    "Character image storage failed, uploaded files will be cleaned up - profileId={}, resourceId={}",
                    profileId,
                    resourceId,
                    e);
            characterImageStorage.deleteQuietly(baseImageKey);
            characterImageStorage.deleteQuietly(thumbnailImageKey);
            throw e;
        }
    }

    private Character saveCharacter(
            Profile profile,
            FaceStyle faceStyle,
            CharacterAiGenerateResponse aiResponse,
            StoredCharacterImages storedImages) {
        CharacterAiMetadataResponse aiCharacter = aiResponse.getCharacter();
        return characterRepository.save(Character.create(
                profile,
                faceStyle,
                trimToNull(aiCharacter.getObjectName()),
                storedImages.baseImageUrl(),
                storedImages.thumbnailImageUrl(),
                serializeFacePosition(aiResponse.getFacePosition()),
                trimToNull(aiCharacter.getSpeakingStyle()),
                trimToNull(aiCharacter.getVoiceType())));
    }

    private void validateAiResponse(CharacterAiGenerateResponse aiResponse) {
        if (aiResponse == null
                || aiResponse.getCharacter() == null
                || aiResponse.getImage() == null
                || aiResponse.getFacePosition() == null) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }

        CharacterAiMetadataResponse character = aiResponse.getCharacter();
        CharacterAiPersonalityResponse personality = character.getPersonality();
        CharacterAiImageResponse image = aiResponse.getImage();
        CharacterAiFacePositionResponse facePosition = aiResponse.getFacePosition();

        if (isBlank(character.getObjectName())
                || personality == null
                || personality.getPersonalityId() == null
                || isBlank(character.getSpeakingStyle())
                || isBlank(character.getVoiceType())
                || isBlank(image.getBase64())
                || image.getWidth() == null
                || image.getHeight() == null
                || image.getWidth() <= 0
                || image.getHeight() <= 0
                || facePosition.getParts() == null
                || facePosition.getParts().isEmpty()
                || hasInvalidFacePositionPart(facePosition, "leftEye")
                || hasInvalidFacePositionPart(facePosition, "rightEye")
                || hasInvalidFacePositionPart(facePosition, "nose")
                || hasInvalidFacePositionPart(facePosition, "mouth")) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
    }

    private boolean hasInvalidFacePositionPart(CharacterAiFacePositionResponse facePosition, String partName) {
        var part = facePosition.getParts().get(partName);
        return part == null
                || part.getCenterX() == null
                || part.getCenterY() == null
                || part.getWidth() == null
                || part.getHeight() == null
                || part.getCenterX() < 0
                || part.getCenterX() > 1
                || part.getCenterY() < 0
                || part.getCenterY() > 1
                || part.getWidth() <= 0
                || part.getHeight() <= 0;
    }

    private JsonNode parsePartMetadata(Face face) {
        try {
            return objectMapper.readTree(face.getPartMetadata());
        } catch (JsonProcessingException e) {
            throw new BbaekkomException(ErrorCode.FACE_ASSET_NOT_FOUND);
        }
    }

    private String serializeFacePosition(CharacterAiFacePositionResponse facePosition) {
        try {
            return objectMapper.writeValueAsString(facePosition);
        } catch (JsonProcessingException e) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
    }

    private byte[] decodeBase64(String base64) {
        try {
            return java.util.Base64.getDecoder().decode(base64);
        } catch (IllegalArgumentException e) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
    }

    private String createCharacterImageKey(Long profileId, String resourceId, String fileName) {
        return "%s/%s/%s/%s".formatted(CHARACTER_IMAGE_PREFIX, profileId, resourceId, fileName);
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private String trimToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private record StoredCharacterImages(
            String baseImageUrl,
            String thumbnailImageUrl) {
    }
}

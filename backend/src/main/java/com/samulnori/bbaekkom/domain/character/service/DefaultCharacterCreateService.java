package com.samulnori.bbaekkom.domain.character.service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.samulnori.bbaekkom.common.enums.Emotion;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.domain.character.entity.Character;
import com.samulnori.bbaekkom.domain.character.entity.Face;
import com.samulnori.bbaekkom.domain.character.entity.FaceStyle;
import com.samulnori.bbaekkom.domain.character.entity.Personality;
import com.samulnori.bbaekkom.domain.character.repository.CharacterRepository;
import com.samulnori.bbaekkom.domain.character.repository.FaceRepository;
import com.samulnori.bbaekkom.domain.character.repository.FaceStyleRepository;
import com.samulnori.bbaekkom.domain.character.repository.PersonalityRepository;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import java.io.IOException;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DefaultCharacterCreateService {

    private static final String DEFAULT_CHARACTERS_JSON = "default-characters.json";
    private static final int STYLE_CODE_MAX_LENGTH = 50;
    private static final int STYLE_CODE_SUFFIX_LENGTH = 8;

    private final PersonalityRepository personalityRepository;
    private final FaceStyleRepository faceStyleRepository;
    private final FaceRepository faceRepository;
    private final CharacterRepository characterRepository;
    private final ObjectMapper objectMapper;

    @Transactional(propagation = Propagation.MANDATORY)
    public void createDefaultCharacters(Profile profile) {
        Arrays.stream(loadTemplates())
                .forEach(template -> createDefaultCharacter(profile, template));
    }

    private DefaultCharacterTemplate[] loadTemplates() {
        try {
            ClassPathResource resource = new ClassPathResource(DEFAULT_CHARACTERS_JSON);
            return objectMapper.readValue(resource.getInputStream(), DefaultCharacterTemplate[].class);
        } catch (IOException e) {
            throw new BbaekkomException(ErrorCode.DEFAULT_CHARACTER_CREATION_FAILED);
        }
    }

    private void createDefaultCharacter(Profile profile, DefaultCharacterTemplate template) {
        Personality personality = personalityRepository.save(Personality.create(
                template.personality().personalityName()));
        FaceStyle faceStyle = faceStyleRepository.save(FaceStyle.create(
                personality,
                createScopedStyleCode(template.faceStyle().styleCode())));

        List<Face> faces = template.faces().stream()
                .map(face -> Face.create(
                        faceStyle,
                        face.emotion(),
                        face.leftEyeUrl(),
                        face.rightEyeUrl(),
                        face.noseUrl(),
                        face.mouthUrl(),
                        serializeJson(face.partMetadata())))
                .toList();
        faceRepository.saveAll(faces);

        DefaultCharacter character = template.character();
        characterRepository.save(Character.createDefault(
                profile,
                faceStyle,
                character.characterName(),
                character.objectName(),
                character.characterImageUrl(),
                character.thumbnailImageUrl(),
                serializeJson(character.facePosition()),
                character.speakingStyle(),
                character.voiceType(),
                character.lastTimerMinutes()));
    }

    private String serializeJson(JsonNode jsonNode) {
        try {
            return objectMapper.writeValueAsString(jsonNode);
        } catch (JsonProcessingException e) {
            throw new BbaekkomException(ErrorCode.DEFAULT_CHARACTER_CREATION_FAILED);
        }
    }

    private String createScopedStyleCode(String styleCode) {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, STYLE_CODE_SUFFIX_LENGTH);
        int baseMaxLength = STYLE_CODE_MAX_LENGTH - suffix.length() - 1;
        String base = styleCode.length() > baseMaxLength ? styleCode.substring(0, baseMaxLength) : styleCode;
        return "%s_%s".formatted(base, suffix);
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    private record DefaultCharacterTemplate(
            DefaultCharacter character,
            DefaultPersonality personality,
            DefaultFaceStyle faceStyle,
            List<DefaultFace> faces) {
    }

    private record DefaultCharacter(
            String characterName,
            String objectName,
            String characterImageUrl,
            String thumbnailImageUrl,
            JsonNode facePosition,
            String speakingStyle,
            String voiceType,
            Integer lastTimerMinutes) {
    }

    private record DefaultPersonality(String personalityName) {
    }

    private record DefaultFaceStyle(String styleCode) {
    }

    private record DefaultFace(
            Emotion emotion,
            String leftEyeUrl,
            String rightEyeUrl,
            String noseUrl,
            String mouthUrl,
            JsonNode partMetadata) {
    }
}

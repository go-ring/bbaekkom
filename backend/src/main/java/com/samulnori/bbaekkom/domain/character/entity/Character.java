package com.samulnori.bbaekkom.domain.character.entity;

import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "characters")
public class Character {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "character_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "profile_id", nullable = false)
    private Profile profile;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "face_style_id", nullable = false)
    private FaceStyle faceStyle;

    @Column(name = "character_name", length = 20)
    private String characterName;

    @Column(name = "object_name", length = 50)
    private String objectName;

    @Column(name = "character_image_url", nullable = false, length = 2048)
    private String characterImageUrl;

    @Column(name = "thumbnail_image_url", nullable = false, length = 2048)
    private String thumbnailImageUrl;

    @Column(name = "face_position", nullable = false, columnDefinition = "json")
    private String facePosition;

    @Column(name = "speaking_style", length = 50)
    private String speakingStyle;

    @Column(name = "voice_type")
    private String voiceType;

    @Column(name = "last_chat_at")
    private LocalDateTime lastChatAt;

    @Column(name = "last_timer_minutes", columnDefinition = "int unsigned")
    private Integer lastTimerMinutes;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public static Character create(
            Profile profile,
            FaceStyle faceStyle,
            String objectName,
            String characterImageUrl,
            String thumbnailImageUrl,
            String facePosition,
            String speakingStyle,
            String voiceType) {
        Character character = new Character();
        character.profile = profile;
        character.faceStyle = faceStyle;
        character.characterName = null;
        character.objectName = objectName;
        character.characterImageUrl = characterImageUrl;
        character.thumbnailImageUrl = thumbnailImageUrl;
        character.facePosition = facePosition;
        character.speakingStyle = speakingStyle;
        character.voiceType = voiceType;
        LocalDateTime now = LocalDateTime.now();
        character.createdAt = now;
        character.updatedAt = now;
        return character;
    }

    public static Character createDefault(
            Profile profile,
            FaceStyle faceStyle,
            String characterName,
            String objectName,
            String characterImageUrl,
            String thumbnailImageUrl,
            String facePosition,
            String speakingStyle,
            String voiceType,
            Integer lastTimerMinutes) {
        Character character = create(
                profile,
                faceStyle,
                objectName,
                characterImageUrl,
                thumbnailImageUrl,
                facePosition,
                speakingStyle,
                voiceType);
        character.characterName = characterName;
        character.lastChatAt = null;
        character.lastTimerMinutes = lastTimerMinutes;
        return character;
    }

    public Personality getPersonality() {
        return faceStyle.getPersonality();
    }

    public void updateCharacterName(String characterName) {
        this.characterName = characterName;
        this.updatedAt = LocalDateTime.now();
    }

    public void updateLastChatInfo(LocalDateTime lastChatAt, Integer lastTimerMinutes) {
        this.lastChatAt = lastChatAt;
        this.lastTimerMinutes = lastTimerMinutes;
        this.updatedAt = LocalDateTime.now();
    }
}

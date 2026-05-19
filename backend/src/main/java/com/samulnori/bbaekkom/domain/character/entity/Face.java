package com.samulnori.bbaekkom.domain.character.entity;

import com.samulnori.bbaekkom.common.enums.Emotion;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "faces")
public class Face {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "face_id", columnDefinition = "bigint unsigned")
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "face_style_id", nullable = false)
    private FaceStyle faceStyle;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Emotion emotion;

    @Column(name = "left_eye_url", nullable = false, length = 2048)
    private String leftEyeUrl;

    @Column(name = "right_eye_url", nullable = false, length = 2048)
    private String rightEyeUrl;

    @Column(name = "nose_url", nullable = false, length = 2048)
    private String noseUrl;

    @Column(name = "mouth_url", nullable = false, length = 2048)
    private String mouthUrl;

    @Column(name = "part_metadata", nullable = false, columnDefinition = "json")
    private String partMetadata;

    public static Face create(
            FaceStyle faceStyle,
            Emotion emotion,
            String leftEyeUrl,
            String rightEyeUrl,
            String noseUrl,
            String mouthUrl,
            String partMetadata) {
        Face face = new Face();
        face.faceStyle = faceStyle;
        face.emotion = emotion;
        face.leftEyeUrl = leftEyeUrl;
        face.rightEyeUrl = rightEyeUrl;
        face.noseUrl = noseUrl;
        face.mouthUrl = mouthUrl;
        face.partMetadata = partMetadata;
        return face;
    }
}

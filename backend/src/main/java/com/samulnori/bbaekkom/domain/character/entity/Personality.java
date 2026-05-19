package com.samulnori.bbaekkom.domain.character.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "personalities")
public class Personality {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "personality_id", columnDefinition = "bigint unsigned")
    private Long id;

    @Column(name = "personality_name", nullable = false, length = 50)
    private String personalityName;

    public static Personality create(String personalityName) {
        Personality personality = new Personality();
        personality.personalityName = personalityName;
        return personality;
    }
}

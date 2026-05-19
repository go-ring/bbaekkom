package com.samulnori.bbaekkom.domain.report.repository;

import com.samulnori.bbaekkom.domain.report.entity.Emotion;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmotionRepository extends JpaRepository<Emotion, Long> {

    List<Emotion> findAllByEmotionNameIn(Collection<String> emotionNames);
}

package com.samulnori.bbaekkom.domain.character.repository;

import com.samulnori.bbaekkom.domain.character.entity.HiddenPrompt;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface HiddenPromptRepository extends JpaRepository<HiddenPrompt, Long> {
    List<HiddenPrompt> findAllByCharacterId(Long characterId);

    List<HiddenPrompt> findAllByCharacterIdInOrderByCharacterIdAscIdAsc(List<Long> characterIds);

    long countByCharacterId(Long characterId);
}

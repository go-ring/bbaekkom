package com.samulnori.bbaekkom.domain.character.repository;

import com.samulnori.bbaekkom.domain.character.entity.Character;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import java.util.Optional;

public interface CharacterRepository extends JpaRepository<Character, Long> {

    @Query("SELECT c FROM Character c " +
           "JOIN FETCH c.profile p " +
           "JOIN FETCH p.user u " +
           "JOIN FETCH c.faceStyle fs " +
           "JOIN FETCH fs.personality pe " +
           "WHERE c.id = :id")
    Optional<Character> findByIdWithProfile(@Param("id") Long id);

    @Query("SELECT c FROM Character c " +
           "WHERE c.profile.id = :profileId " +
           "ORDER BY CASE WHEN c.lastChatAt IS NULL THEN 0 ELSE 1 END ASC, " +
           "c.lastChatAt DESC, c.createdAt DESC")
    Page<Character> findAllByProfileIdCustomSort(@Param("profileId") Long profileId, Pageable pageable);

    Page<Character> findAllByProfileId(Long profileId, Pageable pageable);

    @EntityGraph(attributePaths = {"profile", "profile.user", "faceStyle", "faceStyle.personality"})
    Optional<Character> findFirstByProfileIdAndLastChatAtIsNotNullOrderByLastChatAtDesc(Long profileId);
}

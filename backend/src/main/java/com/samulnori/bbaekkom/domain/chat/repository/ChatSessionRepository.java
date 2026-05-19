package com.samulnori.bbaekkom.domain.chat.repository;

import com.samulnori.bbaekkom.domain.chat.entity.ChatSession;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ChatSessionRepository extends JpaRepository<ChatSession, Long> {

    @Query("SELECT cs FROM ChatSession cs " +
           "JOIN FETCH cs.character c " +
           "JOIN FETCH c.faceStyle fs " +
           "JOIN FETCH fs.personality pe " +
           "JOIN FETCH c.profile p " +
           "JOIN FETCH p.user u " +
           "WHERE cs.id = :id")
    Optional<ChatSession> findByIdWithProfile(@Param("id") Long id);

    @Query("SELECT cs.requestedTimerMinutes FROM ChatSession cs " +
           "JOIN cs.character c " +
           "JOIN c.profile p " +
           "WHERE p.id = :profileId " +
           "ORDER BY cs.startedAt DESC, cs.id DESC")
    List<Integer> findRequestedTimerMinutesByProfileIdOrderByStartedAtDesc(
            @Param("profileId") Long profileId,
            Pageable pageable);

    @Query("SELECT cs FROM ChatSession cs " +
           "JOIN FETCH cs.character c " +
           "WHERE c.profile.id = :profileId " +
           "AND cs.isActive = true")
    List<ChatSession> findActiveSessionsByProfileId(@Param("profileId") Long profileId);

    @Query("SELECT cs FROM ChatSession cs " +
           "JOIN cs.character c " +
           "WHERE c.profile.id = :profileId " +
           "AND cs.startedAt >= :startDate AND cs.startedAt < :endDate")
    List<ChatSession> findByProfileIdAndDateRange(
            @Param("profileId") Long profileId,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);

    @Query("SELECT cs FROM ChatSession cs " +
           "JOIN cs.character c " +
           "WHERE c.profile.id = :profileId " +
           "AND cs.startedAt >= :startDate AND cs.startedAt < :endDate " +
           "AND cs.isActive = false " +
           "AND cs.endedAt IS NOT NULL " +
           "AND cs.conversationSummary IS NOT NULL")
    List<ChatSession> findReportableSessionsByProfileIdAndDateRange(
            @Param("profileId") Long profileId,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);

    @Query("""
            SELECT cs
            FROM ChatSession cs
            JOIN FETCH cs.character c
            JOIN FETCH c.faceStyle fs
            JOIN FETCH fs.personality pe
            JOIN FETCH c.profile p
            WHERE p.id = :profileId
            AND cs.isActive = false
            AND cs.endedAt IS NOT NULL
            AND cs.endedAt >= :startDate
            AND cs.endedAt < :endDate
            ORDER BY cs.endedAt ASC, cs.id ASC
            """)
    List<ChatSession> findEndedSessionsByProfileIdAndEndedAtRange(
            @Param("profileId") Long profileId,
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate);
}

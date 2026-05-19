package com.samulnori.bbaekkom.domain.report.repository;

import com.samulnori.bbaekkom.domain.report.entity.ReportDevelopmentLevel;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.domain.Pageable;
import java.util.Optional;

public interface ReportDevelopmentLevelRepository extends JpaRepository<ReportDevelopmentLevel, Long> {
    Optional<ReportDevelopmentLevel> findByReportId(Long reportId);

    @Query("""
            SELECT rdl
            FROM ReportDevelopmentLevel rdl
            JOIN FETCH rdl.report r
            WHERE r.profile.id = :profileId
            ORDER BY r.createdAt DESC, r.id DESC
            """)
    List<ReportDevelopmentLevel> findLatestByProfileId(@Param("profileId") Long profileId, Pageable pageable);
}

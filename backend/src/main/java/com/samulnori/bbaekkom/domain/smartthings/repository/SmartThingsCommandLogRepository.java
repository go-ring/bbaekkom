package com.samulnori.bbaekkom.domain.smartthings.repository;

import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsCommandLog;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SmartThingsCommandLogRepository extends JpaRepository<SmartThingsCommandLog, Long> {
}

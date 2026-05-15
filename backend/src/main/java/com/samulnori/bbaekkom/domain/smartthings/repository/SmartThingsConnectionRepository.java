package com.samulnori.bbaekkom.domain.smartthings.repository;

import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsConnection;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SmartThingsConnectionRepository extends JpaRepository<SmartThingsConnection, Long> {

    Optional<SmartThingsConnection> findByUserId(Long userId);

    boolean existsByUserId(Long userId);

    void deleteByUserId(Long userId);
}

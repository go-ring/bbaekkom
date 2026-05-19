package com.samulnori.bbaekkom.domain.smartthings.repository;

import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsConnection;
import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsDevice;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SmartThingsDeviceRepository extends JpaRepository<SmartThingsDevice, Long> {

    List<SmartThingsDevice> findAllByConnectionUserIdAndIsActiveTrue(Long userId);

    List<SmartThingsDevice> findAllByConnection(SmartThingsConnection connection);

    Optional<SmartThingsDevice> findByIdAndConnectionUserIdAndIsActiveTrue(Long id, Long userId);

    Optional<SmartThingsDevice> findByConnectionUserIdAndIsDefaultTrueAndIsActiveTrue(Long userId);

    boolean existsByConnectionUserIdAndIsDefaultTrueAndIsActiveTrue(Long userId);

    Optional<SmartThingsDevice> findByConnectionAndExternalDeviceId(SmartThingsConnection connection, String externalDeviceId);
}

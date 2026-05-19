package com.samulnori.bbaekkom.domain.smartthings.repository;

import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsSetting;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SmartThingsSettingRepository extends JpaRepository<SmartThingsSetting, Long> {

    Optional<SmartThingsSetting> findBySettingKey(String settingKey);
}

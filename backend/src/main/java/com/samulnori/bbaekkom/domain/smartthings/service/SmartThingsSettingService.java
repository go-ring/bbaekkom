package com.samulnori.bbaekkom.domain.smartthings.service;

import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsSetting;
import com.samulnori.bbaekkom.domain.smartthings.repository.SmartThingsSettingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SmartThingsSettingService {

    private static final String TRUE = "true";
    private static final String ENABLED = "1";

    private final SmartThingsSettingRepository smartThingsSettingRepository;

    /**
     * AI가 모든 대화 응답에 조명 커맨드를 반드시 포함해야 하는지 전역 설정에서 조회합니다.
     */
    public boolean isDevLightOptionEnabled() {
        return smartThingsSettingRepository.findBySettingKey(SmartThingsSetting.DEV_LIGHT_OPTION_KEY)
                .map(SmartThingsSetting::getSettingValue)
                .map(this::isEnabled)
                .orElse(false);
    }

    private boolean isEnabled(String settingValue) {
        return TRUE.equalsIgnoreCase(settingValue) || ENABLED.equals(settingValue);
    }

    @Transactional
    public boolean toggleDevLightOption() {
        SmartThingsSetting setting = smartThingsSettingRepository.findBySettingKey(SmartThingsSetting.DEV_LIGHT_OPTION_KEY)
                .orElseGet(() -> smartThingsSettingRepository.save(
                        SmartThingsSetting.builder()
                                .settingKey(SmartThingsSetting.DEV_LIGHT_OPTION_KEY)
                                .settingValue("false")
                                .build()
                ));

        boolean nextValue = !isEnabled(setting.getSettingValue());
        setting.updateValue(nextValue ? "true" : "false");
        return nextValue;
    }
}

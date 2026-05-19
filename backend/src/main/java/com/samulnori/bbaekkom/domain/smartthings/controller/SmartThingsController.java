package com.samulnori.bbaekkom.domain.smartthings.controller;

import com.samulnori.bbaekkom.common.dto.ApiResponse;
import com.samulnori.bbaekkom.domain.smartthings.dto.request.SmartThingsCommandExecuteRequest;
import com.samulnori.bbaekkom.domain.smartthings.dto.request.SmartThingsOAuthCallbackRequest;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsAuthorizationUrlResponse;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsCommandResponse;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsConnectionResponse;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsDeviceResponse;
import com.samulnori.bbaekkom.domain.smartthings.config.SmartThingsProperties;
import com.samulnori.bbaekkom.domain.smartthings.service.SmartThingsService;
import com.samulnori.bbaekkom.domain.smartthings.service.SmartThingsSettingService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

@RestController
@RequiredArgsConstructor
@Validated
@RequestMapping("/api/v1/smartthings")
public class SmartThingsController {

    private final SmartThingsService smartThingsService;
    private final SmartThingsProperties smartThingsProperties;
    private final SmartThingsSettingService smartThingsSettingService;

    @GetMapping("/authorization-url")
    public ResponseEntity<ApiResponse<SmartThingsAuthorizationUrlResponse>> getAuthorizationUrl() {
        return ResponseEntity.ok(ApiResponse.success(
                HttpStatus.OK.value(),
                "스마트싱스 인증 URL이 생성되었습니다.",
                smartThingsService.getAuthorizationUrl()));
    }

    @GetMapping(value = "/callback", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> oauthCallback(
            @RequestParam(name = "code", required = false) String code,
            @RequestParam(name = "error", required = false) String error) {
        String redirectUrl = UriComponentsBuilder
                .fromUriString(smartThingsProperties.getAppRedirectUri())
                .queryParamIfPresent("code", Optional.ofNullable(code))
                .queryParamIfPresent("error", Optional.ofNullable(error))
                .build()
                .toUriString();

        return ResponseEntity.ok("""
                <!doctype html>
                <html lang="ko">
                  <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    <title>SmartThings 연결 중</title>
                  </head>
                  <body>
                    <p>SmartThings 연결을 완료하는 중입니다. 앱으로 돌아가 주세요.</p>
                    <script>
                      window.location.replace("%s");
                    </script>
                    <a href="%s">앱으로 돌아가기</a>
                  </body>
                </html>
                """.formatted(redirectUrl, redirectUrl));
    }

    @GetMapping("/connection")
    public ResponseEntity<ApiResponse<SmartThingsConnectionResponse>> getConnection(
            @AuthenticationPrincipal Long userId) {
        return ResponseEntity.ok(ApiResponse.success(
                HttpStatus.OK.value(),
                "스마트싱스 연동 상태를 조회했습니다.",
                smartThingsService.getConnection(userId)));
    }

    @PostMapping("/connection")
    public ResponseEntity<ApiResponse<SmartThingsConnectionResponse>> connect(
            @AuthenticationPrincipal Long userId,
            @RequestBody @Valid SmartThingsOAuthCallbackRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success(
                HttpStatus.CREATED.value(),
                "스마트싱스가 연동되었습니다.",
                smartThingsService.connect(userId, request.getCode())));
    }

    @DeleteMapping("/connection")
    public ResponseEntity<ApiResponse<Void>> disconnect(@AuthenticationPrincipal Long userId) {
        smartThingsService.disconnect(userId);
        return ResponseEntity.ok(ApiResponse.success(HttpStatus.OK.value(), "스마트싱스 연동이 해제되었습니다."));
    }

    @PostMapping("/devices/sync")
    public ResponseEntity<ApiResponse<List<SmartThingsDeviceResponse>>> syncDevices(
            @AuthenticationPrincipal Long userId) {
        return ResponseEntity.ok(ApiResponse.success(
                HttpStatus.OK.value(),
                "스마트싱스 기기 목록을 동기화했습니다.",
                smartThingsService.syncDevices(userId)));
    }

    @GetMapping("/devices")
    public ResponseEntity<ApiResponse<List<SmartThingsDeviceResponse>>> getDevices(
            @AuthenticationPrincipal Long userId) {
        return ResponseEntity.ok(ApiResponse.success(
                HttpStatus.OK.value(),
                "스마트싱스 기기 목록을 조회했습니다.",
                smartThingsService.getDevices(userId)));
    }

    @GetMapping("/devices/{device_id}/status")
    public ResponseEntity<ApiResponse<Object>> getDeviceStatus(
            @AuthenticationPrincipal Long userId,
            @PathVariable("device_id") @Positive Long deviceId) {
        return ResponseEntity.ok(ApiResponse.success(
                HttpStatus.OK.value(),
                "스마트싱스 기기 상태를 조회했습니다.",
                smartThingsService.getDeviceStatus(userId, deviceId)));
    }

    @PostMapping("/devices/{device_id}/default-light")
    public ResponseEntity<ApiResponse<SmartThingsDeviceResponse>> setDefaultLight(
            @AuthenticationPrincipal Long userId,
            @PathVariable("device_id") @Positive Long deviceId) {
        return ResponseEntity.ok(ApiResponse.success(
                HttpStatus.OK.value(),
                "기본 스마트싱스 조명을 선택했습니다.",
                smartThingsService.setDefaultLight(userId, deviceId)));
    }

    @PostMapping("/commands/execute")
    public ResponseEntity<ApiResponse<SmartThingsCommandResponse>> executeCommand(
            @AuthenticationPrincipal Long userId,
            @RequestBody @Valid SmartThingsCommandExecuteRequest request) {
        return commandResponse(smartThingsService.executeCommand(userId, request));
    }

    @PostMapping("/settings/dev-light-option/toggle")
    public ResponseEntity<ApiResponse<Boolean>> toggleDevLightOption() {
        return ResponseEntity.ok(ApiResponse.success(
                HttpStatus.OK.value(),
                "개발용 조명 강제 옵션이 토글되었습니다.",
                smartThingsSettingService.toggleDevLightOption()));
    }

    private ResponseEntity<ApiResponse<SmartThingsCommandResponse>> commandResponse(SmartThingsCommandResponse response) {
        return ResponseEntity.status(HttpStatus.ACCEPTED).body(ApiResponse.success(
                HttpStatus.ACCEPTED.value(),
                "스마트싱스 명령이 접수되었습니다.",
                response));
    }
}

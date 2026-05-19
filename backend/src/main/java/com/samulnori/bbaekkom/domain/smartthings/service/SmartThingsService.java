package com.samulnori.bbaekkom.domain.smartthings.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.domain.smartthings.client.SmartThingsClient;
import com.samulnori.bbaekkom.domain.smartthings.client.SmartThingsClient.DeviceResponse;
import com.samulnori.bbaekkom.domain.smartthings.config.SmartThingsProperties;
import com.samulnori.bbaekkom.domain.smartthings.dto.request.SmartThingsCommandExecuteRequest;
import com.samulnori.bbaekkom.domain.smartthings.dto.request.SmartThingsCommandExecuteRequest.Command;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsAuthorizationUrlResponse;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsCommandResponse;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsConnectionResponse;
import com.samulnori.bbaekkom.domain.smartthings.dto.response.SmartThingsDeviceResponse;
import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsCommandLog;
import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsConnection;
import com.samulnori.bbaekkom.domain.smartthings.entity.SmartThingsDevice;
import com.samulnori.bbaekkom.domain.smartthings.repository.SmartThingsCommandLogRepository;
import com.samulnori.bbaekkom.domain.smartthings.repository.SmartThingsConnectionRepository;
import com.samulnori.bbaekkom.domain.smartthings.repository.SmartThingsDeviceRepository;
import com.samulnori.bbaekkom.domain.user.entity.User;
import com.samulnori.bbaekkom.domain.user.repository.UserRepository;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SmartThingsService {

    private static final String SMARTTHINGS_SCOPES =
            "r:devices:* x:devices:* r:locations:*";

    private final SmartThingsProperties properties;
    private final SmartThingsClient smartThingsClient;
    private final SmartThingsTokenCryptoService cryptoService;
    private final SmartThingsConnectionRepository connectionRepository;
    private final SmartThingsDeviceRepository deviceRepository;
    private final SmartThingsCommandLogRepository commandLogRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    /**
     * SmartThings OAuth 인증 화면으로 이동하기 위한 URL을 생성합니다.
     *
     * @return SmartThings 인증 URL 응답
     */
    public SmartThingsAuthorizationUrlResponse getAuthorizationUrl() {
        requireConfig();
        String url = properties.getAuthBaseUrl()
                + "?response_type=code"
                + "&client_id=" + encode(properties.getClientId())
                + "&redirect_uri=" + encode(properties.getRedirectUri())
                + "&scope=" + encode(SMARTTHINGS_SCOPES);
        return SmartThingsAuthorizationUrlResponse.builder()
                .authorizationUrl(url)
                .build();
    }

    /**
     * 사용자의 SmartThings 연동 상태를 조회합니다.
     *
     * @param userId 로그인 사용자 ID
     * @return 연동 여부와 토큰 만료 정보
     */
    public SmartThingsConnectionResponse getConnection(Long userId) {
        return connectionRepository.findByUserId(userId)
                .map(SmartThingsConnectionResponse::connected)
                .orElseGet(SmartThingsConnectionResponse::disconnected);
    }

    public boolean isConnected(Long userId) {
        return connectionRepository.existsByUserId(userId);
    }

    public boolean hasDefaultLight(Long userId) {
        return deviceRepository.existsByConnectionUserIdAndIsDefaultTrueAndIsActiveTrue(userId);
    }

    /**
     * OAuth 인증 코드로 SmartThings 토큰을 발급받아 저장하고 기기 목록을 동기화합니다.
     *
     * @param userId 로그인 사용자 ID
     * @param code SmartThings OAuth 인증 코드
     * @return 저장된 SmartThings 연동 정보
     */
    @Transactional
    public SmartThingsConnectionResponse connect(Long userId, String code) {
        requireConfig();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.USER_NOT_FOUND));
        SmartThingsClient.TokenResponse token = smartThingsClient.exchangeCode(code);
        SmartThingsConnection connection = connectionRepository.findByUserId(userId)
                .orElse(null);
        LocalDateTime expiresAt = expiresAt(token.expiresIn());
        String encryptedAccessToken = cryptoService.encrypt(token.accessToken());
        String encryptedRefreshToken = cryptoService.encrypt(token.refreshToken());

        if (connection == null) {
            connection = SmartThingsConnection.create(
                    user,
                    encryptedAccessToken,
                    encryptedRefreshToken,
                    token.scope(),
                    expiresAt);
        } else {
            connection.updateTokens(encryptedAccessToken, encryptedRefreshToken, token.scope(), expiresAt);
        }
        SmartThingsConnection saved = connectionRepository.save(connection);
        syncDevicesInternal(saved, token.accessToken());
        return SmartThingsConnectionResponse.connected(saved);
    }

    /**
     * 사용자의 SmartThings 연동 정보를 삭제합니다.
     *
     * @param userId 로그인 사용자 ID
     */
    @Transactional
    public void disconnect(Long userId) {
        connectionRepository.deleteByUserId(userId);
    }

    /**
     * SmartThings API에서 최신 기기 목록을 가져와 로컬 DB와 동기화합니다.
     *
     * @param userId 로그인 사용자 ID
     * @return 동기화 후 활성 기기 목록
     */
    @Transactional
    public List<SmartThingsDeviceResponse> syncDevices(Long userId) {
        SmartThingsConnection connection = getRequiredConnection(userId);
        String accessToken = validAccessToken(connection);
        syncDevicesInternal(connection, accessToken);
        return getDevices(userId);
    }

    /**
     * 로컬 DB에 저장된 사용자의 활성 SmartThings 기기 목록을 조회합니다.
     *
     * @param userId 로그인 사용자 ID
     * @return 활성 SmartThings 기기 목록
     */
    public List<SmartThingsDeviceResponse> getDevices(Long userId) {
        return deviceRepository.findAllByConnectionUserIdAndIsActiveTrue(userId).stream()
                .map(SmartThingsDeviceResponse::from)
                .toList();
    }

    /**
     * SmartThings API에서 특정 기기의 현재 상태를 조회합니다.
     *
     * @param userId 로그인 사용자 ID
     * @param deviceId 로컬 SmartThings 기기 ID
     * @return SmartThings 기기 상태 원본 응답
     */
    public Object getDeviceStatus(Long userId, Long deviceId) {
        SmartThingsConnection connection = getRequiredConnection(userId);
        SmartThingsDevice device = getRequiredDevice(userId, deviceId);
        return smartThingsClient.getDeviceStatus(validAccessToken(connection), device.getExternalDeviceId());
    }

    /**
     * 사용자가 선택한 조명을 기본 SmartThings 조명으로 설정합니다.
     *
     * @param userId 로그인 사용자 ID
     * @param deviceId 기본 조명으로 설정할 로컬 SmartThings 기기 ID
     * @return 기본 조명으로 선택된 기기 정보
     */
    @Transactional
    public SmartThingsDeviceResponse setDefaultLight(Long userId, Long deviceId) {
        SmartThingsDevice device = getRequiredDevice(userId, deviceId);
        validateLightDevice(device);
        deviceRepository.findAllByConnection(device.getConnection())
                .forEach(SmartThingsDevice::unselectAsDefault);
        device.selectAsDefault();
        return SmartThingsDeviceResponse.from(device);
    }

    /**
     * AI가 생성한 SmartThings 명령을 검증하고 실제 SmartThings API 명령으로 변환해 실행합니다.
     *
     * @param userId 로그인 사용자 ID
     * @param request 실행 대상, 동작, 파라미터를 담은 SmartThings 명령 요청
     * @return SmartThings 명령 접수 결과
     */
    @Transactional
    public SmartThingsCommandResponse executeCommand(Long userId, SmartThingsCommandExecuteRequest request) {
        Command commandRequest = request.getCommand();
        SmartThingsDevice device = getDefaultLight(userId);
        validateLightDevice(device);
        SmartThingsCommand command = buildCommand(commandRequest);
        return execute(userId, device, command.commandType(), command.commands());
    }

    /**
     * SmartThings API에 명령을 전송하고 실행 결과를 명령 로그로 저장합니다.
     */
    private SmartThingsCommandResponse execute(Long userId, SmartThingsDevice device, String commandType,
                                               List<Map<String, Object>> commands) {
        SmartThingsConnection connection = getRequiredConnection(userId);
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.USER_NOT_FOUND));
        String payload = toJson(Map.of("commands", commands));
        int statusCode;
        try {
            statusCode = smartThingsClient.executeCommand(
                    validAccessToken(connection),
                    device.getExternalDeviceId(),
                    commands);
        } catch (BbaekkomException e) {
            SmartThingsCommandLog failed = commandLogRepository.save(SmartThingsCommandLog.create(
                    user, device, commandType, payload, false, null, e.getMessage()));
            throw e;
        }
        boolean success = statusCode >= 200 && statusCode < 300;
        SmartThingsCommandLog log = commandLogRepository.save(SmartThingsCommandLog.create(
                user,
                device,
                commandType,
                payload,
                success,
                statusCode,
                success ? null : "스마트싱스 명령이 접수되지 않았습니다."));
        if (!success) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_API_REQUEST_FAILED);
        }
        return SmartThingsCommandResponse.builder()
                .commandLogId(log.getId())
                .deviceId(device.getId())
                .commandType(commandType)
                .accepted(true)
                .build();
    }

    /**
     * 명령 대상이 기본 조명인지, 특정 기기인지에 따라 실제 실행할 기기를 결정합니다.
     */
    private SmartThingsDevice getDefaultLight(Long userId) {
        return deviceRepository.findByConnectionUserIdAndIsDefaultTrueAndIsActiveTrue(userId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.SMARTTHINGS_DEFAULT_LIGHT_NOT_FOUND));
    }

    /**
     * AI 명령 action을 SmartThings capability command payload로 변환합니다.
     */
    private SmartThingsCommand buildCommand(Command request) {
        Map<String, Object> parameters = request.getParameters() == null ? Map.of() : request.getParameters();
        return switch (request.getAction()) {
            case SWITCH -> switchCommand(parameters);
            case SET_BRIGHTNESS -> brightnessCommand(parameters);
            case SET_COLOR -> colorCommand(parameters);
            case SET_COLOR_TEMPERATURE -> colorTemperatureCommand(parameters);
        };
    }

    private SmartThingsCommand switchCommand(Map<String, Object> parameters) {
        Object on = parameters.get("on");
        if (!(on instanceof Boolean value)) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_INVALID_COMMAND);
        }
        return new SmartThingsCommand(
                "SWITCH",
                List.of(command("main", "switch", value ? "on" : "off")));
    }

    private SmartThingsCommand brightnessCommand(Map<String, Object> parameters) {
        int brightness = integerParameter(parameters, "brightness", 0, 100);
        return new SmartThingsCommand(
                "BRIGHTNESS",
                List.of(command("main", "switchLevel", "setLevel", List.of(brightness))));
    }

    private SmartThingsCommand colorCommand(Map<String, Object> parameters) {
        double hue = doubleParameter(parameters, "hue", 0, 100);
        double saturation = doubleParameter(parameters, "saturation", 0, 100);
        return new SmartThingsCommand(
                "COLOR",
                List.of(command(
                        "main",
                        "colorControl",
                        "setColor",
                        List.of(Map.of("hue", hue, "saturation", saturation)))));
    }

    private SmartThingsCommand colorTemperatureCommand(Map<String, Object> parameters) {
        int temperatureKelvin = integerParameter(parameters, "temperatureKelvin", 2500, 6500);
        return new SmartThingsCommand(
                "COLOR_TEMPERATURE",
                List.of(command("main", "colorTemperature", "setColorTemperature", List.of(temperatureKelvin))));
    }

    private int integerParameter(Map<String, Object> parameters, String key, int min, int max) {
        Object value = parameters.get(key);
        if (!(value instanceof Number number)) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_INVALID_COMMAND);
        }
        int intValue = number.intValue();
        if (intValue < min || intValue > max) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_INVALID_COMMAND);
        }
        return intValue;
    }

    private double doubleParameter(Map<String, Object> parameters, String key, double min, double max) {
        Object value = parameters.get(key);
        if (!(value instanceof Number number)) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_INVALID_COMMAND);
        }
        double doubleValue = number.doubleValue();
        if (doubleValue < min || doubleValue > max) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_INVALID_COMMAND);
        }
        return doubleValue;
    }

    /**
     * SmartThings 기기 목록을 upsert하고, 더 이상 응답에 없는 기기는 비활성화합니다.
     */
    private void syncDevicesInternal(SmartThingsConnection connection, String accessToken) {
        SmartThingsClient.DeviceListResponse response = smartThingsClient.getDevices(accessToken);
        Set<String> activeExternalIds = new HashSet<>();
        for (DeviceResponse deviceResponse : response.items()) {
            String capabilities = toJson(deviceResponse.components());
            String deviceType = resolveDeviceType(capabilities);
            SmartThingsDevice device = deviceRepository
                    .findByConnectionAndExternalDeviceId(connection, deviceResponse.deviceId())
                    .orElseGet(() -> SmartThingsDevice.create(
                            connection,
                            deviceResponse.deviceId(),
                            labelOf(deviceResponse),
                            deviceResponse.roomName(),
                            deviceType,
                            capabilities));
            device.update(labelOf(deviceResponse), deviceResponse.roomName(), deviceType, capabilities);
            deviceRepository.save(device);
            activeExternalIds.add(deviceResponse.deviceId());
        }
        for (SmartThingsDevice device : deviceRepository.findAllByConnection(connection)) {
            if (!activeExternalIds.contains(device.getExternalDeviceId())) {
                device.deactivate();
            }
        }
    }

    /**
     * 저장된 access token이 만료 임박이면 refresh token으로 갱신한 뒤 유효한 access token을 반환합니다.
     */
    private String validAccessToken(SmartThingsConnection connection) {
        if (connection.getAccessTokenExpiresAt() == null
                || connection.getAccessTokenExpiresAt().isAfter(LocalDateTime.now().plusMinutes(1))) {
            return cryptoService.decrypt(connection.getAccessTokenEncrypted());
        }
        String refreshToken = cryptoService.decrypt(connection.getRefreshTokenEncrypted());
        if (refreshToken == null) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_NOT_CONNECTED);
        }
        SmartThingsClient.TokenResponse token = smartThingsClient.refresh(refreshToken);
        connection.updateTokens(
                cryptoService.encrypt(token.accessToken()),
                cryptoService.encrypt(token.refreshToken()),
                token.scope(),
                expiresAt(token.expiresIn()));
        return token.accessToken();
    }

    private SmartThingsConnection getRequiredConnection(Long userId) {
        return connectionRepository.findByUserId(userId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.SMARTTHINGS_NOT_CONNECTED));
    }

    private SmartThingsDevice getRequiredDevice(Long userId, Long deviceId) {
        return deviceRepository.findByIdAndConnectionUserIdAndIsActiveTrue(deviceId, userId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.SMARTTHINGS_DEVICE_NOT_FOUND));
    }

    private void validateLightDevice(SmartThingsDevice device) {
        if (!"LIGHT".equals(device.getDeviceType())) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_DEVICE_NOT_FOUND);
        }
    }

    private Map<String, Object> command(String component, String capability, String command) {
        return command(component, capability, command, List.of());
    }

    private Map<String, Object> command(String component, String capability, String command, List<?> arguments) {
        return Map.of(
                "component", component,
                "capability", capability,
                "command", command,
                "arguments", arguments);
    }

    private String labelOf(DeviceResponse deviceResponse) {
        return deviceResponse.label() != null ? deviceResponse.label() : deviceResponse.name();
    }

    private String resolveDeviceType(String capabilities) {
        if (capabilities.contains("switch")) {
            return "LIGHT";
        }
        return "OTHER";
    }

    private LocalDateTime expiresAt(Integer expiresIn) {
        if (expiresIn == null) {
            return null;
        }
        return LocalDateTime.now().plusSeconds(expiresIn);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new BbaekkomException(ErrorCode.INTERNAL_SERVER_ERROR);
        }
    }

    private void requireConfig() {
        if (isBlank(properties.getClientId()) || isBlank(properties.getClientSecret())
                || isBlank(properties.getRedirectUri()) || isBlank(properties.getTokenSecret())) {
            throw new BbaekkomException(ErrorCode.SMARTTHINGS_CONFIG_MISSING);
        }
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private record SmartThingsCommand(String commandType, List<Map<String, Object>> commands) {
    }
}

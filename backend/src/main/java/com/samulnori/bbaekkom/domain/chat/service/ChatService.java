package com.samulnori.bbaekkom.domain.chat.service;

import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.common.util.SqidsUtils;
import com.samulnori.bbaekkom.domain.character.entity.HiddenPrompt;
import com.samulnori.bbaekkom.domain.character.entity.Character;
import com.samulnori.bbaekkom.domain.character.repository.HiddenPromptRepository;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterRenderResourceResponse;
import com.samulnori.bbaekkom.domain.character.service.CharacterRenderResourceService;
import com.samulnori.bbaekkom.domain.chat.client.ChatAiClient;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiBedtimeContextRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiFinalizeRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiMessageRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiSessionInitRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.request.ChatAiSmartThingsContextRequest;
import com.samulnori.bbaekkom.domain.chat.client.dto.response.ChatAiFinalizeResponse;
import com.samulnori.bbaekkom.domain.chat.dto.request.ChatCreateRequest;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatCreateResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatEndResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatMessageListResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatMessageResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatRecentTimerResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatReportDetailResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatSmartThingsReadinessResponse;
import com.samulnori.bbaekkom.domain.chat.entity.ChatMessage;
import com.samulnori.bbaekkom.domain.chat.entity.ChatSession;
import com.samulnori.bbaekkom.domain.chat.repository.ChatMessageRepository;
import com.samulnori.bbaekkom.domain.chat.repository.ChatSessionRepository;
import com.samulnori.bbaekkom.domain.profile.entity.Profile;
import com.samulnori.bbaekkom.domain.report.entity.Report;
import com.samulnori.bbaekkom.domain.report.entity.ReportDevelopmentLevel;
import com.samulnori.bbaekkom.domain.report.repository.ReportDevelopmentLevelRepository;
import com.samulnori.bbaekkom.domain.smartthings.service.SmartThingsSettingService;
import com.samulnori.bbaekkom.domain.smartthings.service.SmartThingsService;
import java.io.IOException;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

/**
 * 채팅(Chat) 도메인 비즈니스 로직 서비스.
 */
@Service
@Slf4j
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ChatService {

    private static final int DEFAULT_REQUESTED_TIMER_MINUTES = 15;
    private static final int CHAT_MESSAGE_PAGE_EXTRA_SIZE = 1;
    private static final int NOON_MINUTE_OF_DAY = 12 * 60;
    private static final DateTimeFormatter SLEEP_TIME_FORMATTER = DateTimeFormatter.ofPattern("H:mm");

    private static final String DEFAULT_AUDIO_FILE_NAME = "audio.wav";
    private static final Set<String> SUPPORTED_AUDIO_CONTENT_TYPES = Set.of(
            "application/octet-stream",
            "audio/wav",
            "audio/x-wav",
            "audio/wave",
            "audio/vnd.wave",
            "audio/mpeg",
            "audio/mp3",
            "audio/mp4",
            "audio/aac",
            "audio/webm",
            "audio/ogg",
            "audio/x-m4a",
            "audio/3gpp",
            "audio/3gpp2",
            "audio/amr");

    private final ChatSessionRepository chatSessionRepository;
    private final ChatMessageRepository chatMessageRepository;
    private final ChatSseService chatSseService;
    private final ChatAiMessageProcessor chatAiMessageProcessor;
    private final ChatAiClient chatAiClient;
    private final SmartThingsService smartThingsService;
    private final SmartThingsSettingService smartThingsSettingService;
    private final HiddenPromptRepository hiddenPromptRepository;
    private final ReportDevelopmentLevelRepository reportDevelopmentLevelRepository;
    private final SqidsUtils sqidsUtils;
    private final OwnershipValidator ownershipValidator;
    private final CharacterRenderResourceService characterRenderResourceService;
    private final TransactionTemplate transactionTemplate;

    /**
     * 대화 세션을 생성합니다.
     * 존재하지 않는 캐릭터이거나, 요청한 유저 소유가 아닌 캐릭터일 경우 예외를 발생시킵니다.
     *
     * @param userId  현재 로그인한 유저의 ID
     * @param request 대화 세션 생성 요청 DTO (characterId, requestedTimerMinutes)
     * @return 생성된 대화 세션의 난독화된 ID를 담은 응답 DTO
     * @throws BbaekkomException 캐릭터가 존재하지 않을 경우 (CHARACTER_NOT_FOUND)
     * @throws BbaekkomException 요청한 유저의 캐릭터가 아닐 경우 (FORBIDDEN)
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ChatCreateResponse createChatSession(Long userId, Long profileId, ChatCreateRequest request) {
        CreatedChatSession createdSession = executeWriteTransaction(
                () -> createChatSessionAfterClosingActiveSessions(userId, profileId, request));

        createdSession.closedSessions().forEach(closedSession -> {
            chatSseService.completeSession(closedSession.chatSessionId());
            updateConversationSummaryIfPossible(closedSession);
        });
        chatAiClient.initializeSession(createdSession.sessionInitRequest());

        return ChatCreateResponse.builder()
                .chatSessionId(sqidsUtils.encode(createdSession.chatSessionId()))
                .character(createdSession.characterResource())
                .smartThings(createSmartThingsReadiness(userId))
                .build();
    }

    private CreatedChatSession createChatSessionAfterClosingActiveSessions(
            Long userId,
            Long profileId,
            ChatCreateRequest request) {

        Character character = ownershipValidator.validateCharacterOwnerInProfile(
                profileId,
                request.getCharacterId(),
                userId);

        List<ClosedChatSession> closedSessions = closeActiveSessionsByProfile(profileId);
        ChatSession chatSession = ChatSession.create(character, request.getRequestedTimerMinutes());
        ChatSession savedSession = chatSessionRepository.save(chatSession);
        CharacterRenderResourceResponse characterResource = characterRenderResourceService
                .getRenderResource(savedSession.getCharacter());

        return new CreatedChatSession(
                savedSession.getId(),
                characterResource,
                createSessionInitRequest(savedSession),
                closedSessions);
    }

    private List<ClosedChatSession> closeActiveSessionsByProfile(Long profileId) {
        return chatSessionRepository.findActiveSessionsByProfileId(profileId)
                .stream()
                .map(chatSession -> {
                    chatSession.end();
                    chatSession.getCharacter().updateLastChatInfo(
                            chatSession.getEndedAt(),
                            chatSession.getRequestedTimerMinutes());
                    log.info(
                            "Existing chat session closed before creating new session - chatSessionId: {}, characterId: {}, endedAt: {}, requestedTimerMinutes: {}",
                            chatSession.getId(),
                            chatSession.getCharacter().getId(),
                            chatSession.getEndedAt(),
                            chatSession.getRequestedTimerMinutes());
                    return ClosedChatSession.from(chatSession);
                })
                .toList();
    }

    private ChatAiSessionInitRequest createSessionInitRequest(ChatSession chatSession) {
        Character character = chatSession.getCharacter();
        Profile profile = character.getProfile();
        List<HiddenPrompt> hiddenPrompts = hiddenPromptRepository.findAllByCharacterId(character.getId());
        ReportDevelopmentLevel developmentLevel = reportDevelopmentLevelRepository
                .findLatestByProfileId(profile.getId(), PageRequest.of(0, 1))
                .stream()
                .findFirst()
                .orElse(null);

        return ChatAiSessionInitRequest.builder()
                .session(ChatAiSessionInitRequest.Session.builder()
                        .chatSessionId(chatSession.getId())
                        .requestedTimerMinutes(chatSession.getRequestedTimerMinutes())
                        .actualDurationSeconds(chatSession.getActualDurationSeconds())
                        .startedAt(chatSession.getStartedAt())
                        .endedAt(chatSession.getEndedAt())
                        .isActive(chatSession.getIsActive())
                        .build())
                .profile(ChatAiSessionInitRequest.Profile.builder()
                        .profileId(profile.getId())
                        .name(profile.getName())
                        .birthDate(profile.getBirthDate())
                        .gender(profile.getGender())
                        .developmentLevel(createDevelopmentLevel(developmentLevel))
                        .build())
                .character(ChatAiSessionInitRequest.Character.builder()
                        .characterId(character.getId())
                        .characterName(character.getCharacterName())
                        .objectName(character.getObjectName())
                        .personality(ChatAiSessionInitRequest.Personality.builder()
                                .personalityId(character.getPersonality().getId())
                                .personalityName(character.getPersonality().getPersonalityName())
                                .build())
                        .speakingStyle(character.getSpeakingStyle())
                        .voiceType(character.getVoiceType())
                        .lastChatAt(character.getLastChatAt())
                        .lastTimerMinutes(character.getLastTimerMinutes())
                        .build())
                .hiddenPrompts(hiddenPrompts.stream()
                        .map(hiddenPrompt -> ChatAiSessionInitRequest.HiddenPrompt.builder()
                                .hiddenPromptId(hiddenPrompt.getId())
                                .prompt(hiddenPrompt.getPrompt())
                                .build())
                        .toList())
                .build();
    }

    private ChatAiSessionInitRequest.DevelopmentLevel createDevelopmentLevel(
            ReportDevelopmentLevel developmentLevel) {
        if (developmentLevel == null) {
            return null;
        }

        Report report = developmentLevel.getReport();
        return ChatAiSessionInitRequest.DevelopmentLevel.builder()
                .reportId(report.getId())
                .developmentLevelId(developmentLevel.getId())
                .developmentLevelSnapshot(report.getDevelopmentLevelSnapshot())
                .sentenceCompletenessPct(developmentLevel.getSentenceCompletenessPct())
                .contextUnderstandingScore(developmentLevel.getContextUnderstandingScore())
                .mluScore(developmentLevel.getMluScore())
                .developmentSummary(report.getDevelopmentSummary())
                .periodStartDate(report.getPeriodStartDate())
                .periodEndDate(report.getPeriodEndDate())
                .build();
    }

    public ChatRecentTimerResponse getRecentTimer(Long userId, Long profileId) {
        ownershipValidator.validateProfileOwner(profileId, userId);

        Integer requestedTimerMinutes = chatSessionRepository
                .findRequestedTimerMinutesByProfileIdOrderByStartedAtDesc(profileId, PageRequest.of(0, 1))
                .stream()
                .findFirst()
                .orElse(DEFAULT_REQUESTED_TIMER_MINUTES);

        return ChatRecentTimerResponse.builder()
                .requestedTimerMinutes(requestedTimerMinutes)
                .build();
    }

    public ChatMessageListResponse getChatMessages(
            Long userId,
            Long profileId,
            String encodedSessionId,
            Long cursor,
            int size) {

        ChatSession chatSession = findOwnedChatSession(userId, profileId, encodedSessionId);

        List<ChatMessage> queriedMessages = chatMessageRepository.findMessagesBeforeCursor(
                chatSession.getId(),
                cursor,
                PageRequest.of(0, size + CHAT_MESSAGE_PAGE_EXTRA_SIZE));

        boolean hasNext = queriedMessages.size() > size;
        List<ChatMessage> pageMessages = new ArrayList<>(
                hasNext ? queriedMessages.subList(0, size) : queriedMessages);
        Collections.reverse(pageMessages);

        Long nextCursor = hasNext && !pageMessages.isEmpty() ? pageMessages.getFirst().getId() : null;
        List<ChatMessageResponse> messages = pageMessages.stream()
                .map(ChatMessageResponse::from)
                .toList();

        return ChatMessageListResponse.builder()
                .chatSessionId(encodedSessionId)
                .messages(messages)
                .hasNext(hasNext)
                .nextCursor(nextCursor)
                .build();
    }

    public ChatReportDetailResponse getChatReportDetail(
            Long userId,
            Long profileId,
            String encodedSessionId) {

        ChatSession chatSession = findOwnedChatSession(userId, profileId, encodedSessionId);
        if (chatSession.getIsActive()) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_REPORT_NOT_READY);
        }

        return ChatReportDetailResponse.from(profileId, encodedSessionId, chatSession);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public void dispatchVoiceMessageToAi(
            Long userId,
            Long profileId,
            String encodedSessionId,
            MultipartFile audio,
            Boolean isInterrupted,
            String sleepTime,
            Boolean smartThingsAvailable) {

        ChatSessionCheckResult sessionCheckResult = executeWriteTransaction(
                () -> checkActiveSessionAndCloseIfTimerExpired(userId, profileId, encodedSessionId));
        if (sessionCheckResult.isClosedByTimer()) {
            chatSseService.completeSession(sessionCheckResult.chatSessionId());
            updateConversationSummaryIfPossible(sessionCheckResult.closedSession());
            log.info(
                    "Chat session closed by timer - chatSessionId: {}, encodedSessionId: {}, requestedTimerMinutes: {}",
                    sessionCheckResult.chatSessionId(),
                    encodedSessionId,
                    sessionCheckResult.requestedTimerMinutes());
            return;
        }

        validateAudioFile(audio);
        if (isInterrupted == null) {
            throw new BbaekkomException(ErrorCode.INVALID_INPUT_VALUE);
        }

        ChatAiMessageRequest aiMessageRequest = createAiMessageRequest(
                userId,
                audio,
                sleepTime,
                smartThingsAvailable,
                sessionCheckResult.startedAt());

        chatAiMessageProcessor.process(sessionCheckResult.chatSessionId(), aiMessageRequest, isInterrupted)
                .subscribe();

        log.info(
                "Chat voice message accepted - chatSessionId: {}, contentType: {}, size: {}, isInterrupted: {}",
                sessionCheckResult.chatSessionId(),
                audio.getContentType(),
                audio.getSize(),
                isInterrupted);
    }

    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public ChatEndResponse endChatSession(Long userId, Long profileId, String encodedSessionId) {
        ClosedChatSession closedSession = executeWriteTransaction(
                () -> closeActiveSession(userId, profileId, encodedSessionId));

        chatSseService.completeSession(closedSession.chatSessionId());
        updateConversationSummaryIfPossible(closedSession);

        return ChatEndResponse.builder()
                .chatSessionId(encodedSessionId)
                .actualDurationSeconds(closedSession.actualDurationSeconds())
                .endedAt(closedSession.endedAt())
                .build();
    }

    private ChatSessionCheckResult checkActiveSessionAndCloseIfTimerExpired(
            Long userId,
            Long profileId,
            String encodedSessionId) {

        ChatSession chatSession = findOwnedActiveSession(userId, profileId, encodedSessionId);
        LocalDateTime now = LocalDateTime.now();
        if (!chatSession.isTimerExpired(now)) {
            return ChatSessionCheckResult.active(chatSession);
        }

        chatSession.closeAtTimerExpiration();
        chatSession.getCharacter().updateLastChatInfo(
                chatSession.getEndedAt(),
                chatSession.getRequestedTimerMinutes());
        return ChatSessionCheckResult.closedByTimer(chatSession);
    }

    private ClosedChatSession closeActiveSession(Long userId, Long profileId, String encodedSessionId) {
        ChatSession chatSession = findOwnedChatSession(userId, profileId, encodedSessionId);

        if (!chatSession.getIsActive()) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_ALREADY_ENDED);
        }

        chatSession.end();
        chatSession.getCharacter().updateLastChatInfo(
                chatSession.getEndedAt(),
                chatSession.getRequestedTimerMinutes());
        return ClosedChatSession.from(chatSession);
    }

    private void updateConversationSummaryIfPossible(ClosedChatSession closedSession) {
        try {
            ChatAiFinalizeResponse finalizeResponse = chatAiClient.finalizeSession(
                    closedSession.chatSessionId(),
                    closedSession.finalizeRequest());
            String conversationSummary = resolveConversationSummary(closedSession.chatSessionId(), finalizeResponse);
            executeWriteTransaction(() -> {
                ChatSession chatSession = findChatSession(closedSession.chatSessionId());
                chatSession.updateConversationSummary(conversationSummary);
                return null;
            });
        } catch (BbaekkomException e) {
            log.warn(
                    "Chat session summary update failed - chatSessionId: {}, errorCode: {}, message: {}",
                    closedSession.chatSessionId(),
                    e.getErrorCode().name(),
                    e.getMessage());
        } catch (RuntimeException e) {
            log.warn("Chat session summary update failed - chatSessionId: {}", closedSession.chatSessionId(), e);
        }
    }

    private String resolveConversationSummary(Long chatSessionId, ChatAiFinalizeResponse response) {
        if (response == null || response.getConversationSummary() == null
                || response.getConversationSummary().isBlank()) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
        if (!chatSessionId.equals(response.getChatSessionId())) {
            throw new BbaekkomException(ErrorCode.AI_SERVER_RESPONSE_ERROR);
        }
        return response.getConversationSummary();
    }

    private ChatSession findOwnedActiveSession(Long userId, Long profileId, String encodedSessionId) {
        ChatSession chatSession = findOwnedChatSession(userId, profileId, encodedSessionId);
        if (!chatSession.getIsActive()) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_ALREADY_ENDED);
        }
        return chatSession;
    }

    private ChatSession findChatSession(Long chatSessionId) {
        return chatSessionRepository.findById(chatSessionId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.CHAT_SESSION_NOT_FOUND));
    }

    private ChatSession findOwnedChatSession(Long userId, Long profileId, String encodedSessionId) {
        Long chatSessionId = sqidsUtils.decode(encodedSessionId);

        if (chatSessionId == null) {
            throw new BbaekkomException(ErrorCode.CHAT_SESSION_NOT_FOUND);
        }

        try {
            return ownershipValidator.validateChatSessionOwnerInProfile(profileId, chatSessionId, userId);
        } catch (BbaekkomException e) {
            throw e;
        }
    }

    private ChatAiMessageRequest createAiMessageRequest(Long userId, MultipartFile audio,
            String sleepTime,
            Boolean smartThingsAvailable,
            LocalDateTime sessionStartedAt) {
        try {
            return ChatAiMessageRequest.builder()
                    .fileContent(audio.getBytes())
                    .fileName(resolveFileName(audio.getOriginalFilename()))
                    .contentType(normalizeContentType(audio.getContentType()))
                    .smartThings(createSmartThingsContext(userId, smartThingsAvailable))
                    .bedtime(createBedtimeContext(sleepTime, sessionStartedAt))
                    .build();
        } catch (IOException e) {
            throw new BbaekkomException(ErrorCode.CHAT_AUDIO_FILE_READ_FAILED);
        }
    }

    private ChatAiBedtimeContextRequest createBedtimeContext(String sleepTime, LocalDateTime sessionStartedAt) {
        if (sleepTime == null || sleepTime.isBlank()) {
            return ChatAiBedtimeContextRequest.builder()
                    .configured(false)
                    .afterBedtime(false)
                    .build();
        }

        LocalTime bedtime = parseSleepTime(sleepTime);
        LocalDateTime now = LocalDateTime.now();
        LocalTime bedtimeWithSessionSecond = bedtime
                .withSecond(sessionStartedAt.getSecond())
                .withNano(0);
        LocalDateTime bedtimeAtToday = now.toLocalDate().atTime(bedtimeWithSessionSecond);
        boolean afterBedtime = !now.isBefore(bedtimeAtToday);

        int nowMinute = now.getHour() * 60 + now.getMinute();
        int bedtimeMinute = bedtimeWithSessionSecond.getHour() * 60 + bedtimeWithSessionSecond.getMinute();
        if (!afterBedtime && nowMinute < NOON_MINUTE_OF_DAY && bedtimeMinute >= NOON_MINUTE_OF_DAY) {
            afterBedtime = true;
        }

        Integer minutesUntilBedtime = null;
        if (!afterBedtime) {
            minutesUntilBedtime = Math.toIntExact(now.until(bedtimeAtToday, ChronoUnit.MINUTES));
        }

        return ChatAiBedtimeContextRequest.builder()
                .configured(true)
                .time(bedtime.format(DateTimeFormatter.ofPattern("HH:mm")))
                .afterBedtime(afterBedtime)
                .minutesUntilBedtime(minutesUntilBedtime)
                .build();
    }

    private LocalTime parseSleepTime(String sleepTime) {
        try {
            return LocalTime.parse(sleepTime.trim(), SLEEP_TIME_FORMATTER);
        } catch (DateTimeParseException e) {
            throw new BbaekkomException(ErrorCode.INVALID_INPUT_VALUE);
        }
    }

    private ChatAiSmartThingsContextRequest createSmartThingsContext(Long userId, Boolean smartThingsAvailable) {
        boolean devLightOption = smartThingsSettingService.isDevLightOptionEnabled();
        boolean connected = smartThingsService.isConnected(userId);
        boolean hasDefaultLight = smartThingsService.hasDefaultLight(userId);

        boolean commandAvailable = (connected && hasDefaultLight);
        if (smartThingsAvailable != null && !devLightOption) {
            commandAvailable = smartThingsAvailable;
        } else if (devLightOption && (connected && hasDefaultLight)) {
            commandAvailable = true;
        }

        List<ChatAiSmartThingsContextRequest.Device> devices = List.of();
        if (connected && hasDefaultLight) {
            devices = smartThingsService.getDevices(userId).stream()
                    .filter(d -> Boolean.TRUE.equals(d.getIsDefault()))
                    .map(d -> ChatAiSmartThingsContextRequest.Device.builder()
                            .deviceId(d.getId())
                            .label(d.getLabel())
                            .roomName(d.getRoomName())
                            .deviceType(d.getDeviceType())
                            .isDefault(d.getIsDefault())
                            .build())
                    .toList();
        }

        return ChatAiSmartThingsContextRequest.builder()
                .available(commandAvailable)
                .devLightOption(devLightOption)
                .devices(devices)
                .build();
    }

    private ChatSmartThingsReadinessResponse createSmartThingsReadiness(Long userId) {
        boolean connected = smartThingsService.isConnected(userId);
        boolean defaultLightConfigured = smartThingsService.hasDefaultLight(userId);

        return ChatSmartThingsReadinessResponse.builder()
                .connected(connected)
                .defaultLightConfigured(defaultLightConfigured)
                .commandAvailable(connected && defaultLightConfigured)
                .build();
    }

    private void validateAudioFile(MultipartFile audio) {
        if (audio == null || audio.isEmpty()) {
            throw new BbaekkomException(ErrorCode.CHAT_AUDIO_FILE_REQUIRED);
        }

        String contentType = normalizeContentType(audio.getContentType());
        if (contentType == null || !SUPPORTED_AUDIO_CONTENT_TYPES.contains(contentType)) {
            throw new BbaekkomException(ErrorCode.UNSUPPORTED_AUDIO_CONTENT_TYPE);
        }
    }

    private String normalizeContentType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return null;
        }
        return contentType.split(";")[0].trim().toLowerCase();
    }

    private String resolveFileName(String fileName) {
        if (fileName == null || fileName.isBlank()) {
            return DEFAULT_AUDIO_FILE_NAME;
        }
        return fileName;
    }

    private <T> T executeWriteTransaction(java.util.function.Supplier<T> supplier) {
        TransactionTemplate writeTransaction = new TransactionTemplate(transactionTemplate.getTransactionManager());
        writeTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRED);
        writeTransaction.setReadOnly(false);
        return writeTransaction.execute(status -> supplier.get());
    }

    private record ChatSessionCheckResult(
            Long chatSessionId,
            Integer requestedTimerMinutes,
            LocalDateTime startedAt,
            ClosedChatSession closedSession) {

        private static ChatSessionCheckResult active(ChatSession chatSession) {
            return new ChatSessionCheckResult(
                    chatSession.getId(),
                    chatSession.getRequestedTimerMinutes(),
                    chatSession.getStartedAt(),
                    null);
        }

        private static ChatSessionCheckResult closedByTimer(ChatSession chatSession) {
            return new ChatSessionCheckResult(
                    chatSession.getId(),
                    chatSession.getRequestedTimerMinutes(),
                    chatSession.getStartedAt(),
                    ClosedChatSession.from(chatSession));
        }

        private boolean isClosedByTimer() {
            return closedSession != null;
        }
    }

    private record CreatedChatSession(
            Long chatSessionId,
            CharacterRenderResourceResponse characterResource,
            ChatAiSessionInitRequest sessionInitRequest,
            List<ClosedChatSession> closedSessions) {
    }

    private record ClosedChatSession(
            Long chatSessionId,
            Integer actualDurationSeconds,
            LocalDateTime endedAt,
            ChatAiFinalizeRequest finalizeRequest) {

        private static ClosedChatSession from(ChatSession chatSession) {
            return new ClosedChatSession(
                    chatSession.getId(),
                    chatSession.getActualDurationSeconds(),
                    chatSession.getEndedAt(),
                    ChatAiFinalizeRequest.builder()
                            .session(ChatAiFinalizeRequest.Session.builder()
                                    .chatSessionId(chatSession.getId())
                                    .requestedTimerMinutes(chatSession.getRequestedTimerMinutes())
                                    .actualDurationSeconds(chatSession.getActualDurationSeconds())
                                    .startedAt(chatSession.getStartedAt())
                                    .endedAt(chatSession.getEndedAt())
                                    .isActive(chatSession.getIsActive())
                                    .build())
                            .build());
        }
    }
}

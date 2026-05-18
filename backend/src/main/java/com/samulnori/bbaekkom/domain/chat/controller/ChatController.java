package com.samulnori.bbaekkom.domain.chat.controller;

import com.samulnori.bbaekkom.common.dto.ApiResponse;
import com.samulnori.bbaekkom.domain.chat.dto.request.ChatCreateRequest;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatCreateResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatEndResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatMessageListResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatRecentTimerResponse;
import com.samulnori.bbaekkom.domain.chat.dto.response.ChatReportDetailResponse;
import com.samulnori.bbaekkom.domain.chat.service.ChatService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Positive;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/profiles/{profile_id}/chats")
@Validated
public class ChatController {

    private static final int DEFAULT_MESSAGE_PAGE_SIZE = 20;
    private static final int MAX_MESSAGE_PAGE_SIZE = 50;

    private final ChatService chatService;

    @PostMapping
    public ResponseEntity<ApiResponse<ChatCreateResponse>> createChatSession(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Positive Long profileId,
            @RequestBody @Valid ChatCreateRequest request) {

        ChatCreateResponse response = chatService.createChatSession(currentUserId, profileId, request);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(ApiResponse.success(
                        HttpStatus.CREATED.value(),
                        "대화 세션 생성 성공",
                        response));
    }

    @GetMapping("/recent-timer")
    public ResponseEntity<ApiResponse<ChatRecentTimerResponse>> getRecentTimer(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Positive Long profileId) {

        ChatRecentTimerResponse response = chatService.getRecentTimer(currentUserId, profileId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "최근 이용 제한 시간 조회 성공",
                        response));
    }

    @GetMapping("/{chat_session_id}/messages")
    public ResponseEntity<ApiResponse<ChatMessageListResponse>> getChatMessages(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Positive Long profileId,
            @PathVariable("chat_session_id") String chatSessionId,
            @RequestParam(name = "cursor", required = false) @Positive Long cursor,
            @RequestParam(name = "size", defaultValue = "" + DEFAULT_MESSAGE_PAGE_SIZE)
            @Min(1) @Max(MAX_MESSAGE_PAGE_SIZE) int size) {

        ChatMessageListResponse response = chatService.getChatMessages(
                currentUserId,
                profileId,
                chatSessionId,
                cursor,
                size);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "대화 메시지 조회 성공",
                        response));
    }

    @PostMapping(value = "/{chat_session_id}/messages", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<Void>> acceptVoiceMessage(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Positive Long profileId,
            @PathVariable("chat_session_id") String chatSessionId,
            @RequestParam("audio") MultipartFile audio,
            @RequestParam("isInterrupted") Boolean isInterrupted,
            @RequestParam(name = "sleepTime", required = false) String sleepTime,
            @RequestParam(name = "smartThingsAvailable", required = false) Boolean smartThingsAvailable) {

        chatService.dispatchVoiceMessageToAi(
                currentUserId,
                profileId,
                chatSessionId,
                audio,
                isInterrupted,
                sleepTime,
                smartThingsAvailable);

        return ResponseEntity
                .status(HttpStatus.ACCEPTED)
                .body(ApiResponse.success(
                        HttpStatus.ACCEPTED.value(),
                        "음성 데이터 접수 완료"));
    }

    @GetMapping("/{chat_session_id}/reports")
    public ResponseEntity<ApiResponse<ChatReportDetailResponse>> getChatReportDetail(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Positive Long profileId,
            @PathVariable("chat_session_id") String chatSessionId) {

        ChatReportDetailResponse response = chatService.getChatReportDetail(
                currentUserId,
                profileId,
                chatSessionId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "대화 리포트 상세 조회 성공",
                        response));
    }

    @PatchMapping("/{chat_session_id}")
    public ResponseEntity<ApiResponse<ChatEndResponse>> endChatSession(
            @AuthenticationPrincipal Long currentUserId,
            @PathVariable("profile_id") @Positive Long profileId,
            @PathVariable("chat_session_id") String chatSessionId) {

        ChatEndResponse response = chatService.endChatSession(currentUserId, profileId, chatSessionId);

        return ResponseEntity
                .status(HttpStatus.OK)
                .body(ApiResponse.success(
                        HttpStatus.OK.value(),
                        "대화 세션 종료 성공",
                        response));
    }
}

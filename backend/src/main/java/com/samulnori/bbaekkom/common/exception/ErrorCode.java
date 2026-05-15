package com.samulnori.bbaekkom.common.exception;

import lombok.Getter;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;

/**
 * 애플리케이션 전역에서 사용하는 에러 코드 정의 Enum.
 * 각 비즈니스 예외 상황에 대응하는 HTTP 상태 코드와 메시지를 관리합니다.
 */
@Getter
@RequiredArgsConstructor
public enum ErrorCode {

    // ========================
    // 공통 (Common)
    // ========================
    /** 서버 내부 오류 */
    INTERNAL_SERVER_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "서버 내부 오류가 발생했습니다."),
    /** 잘못된 요청 값 (유효성 검사 실패 등) */
    INVALID_INPUT_VALUE(HttpStatus.BAD_REQUEST, "잘못된 요청 값입니다."),
    /** 변경된 내용이 없음 */
    NO_CHANGES_DETECTED(HttpStatus.BAD_REQUEST, "수정할 내용이 없습니다."),
    /** 요청한 리소스를 찾을 수 없음 */
    RESOURCE_NOT_FOUND(HttpStatus.NOT_FOUND, "요청한 리소스를 찾을 수 없습니다."),
    /** 지원하지 않는 HTTP 메서드 */
    METHOD_NOT_ALLOWED(HttpStatus.METHOD_NOT_ALLOWED, "지원하지 않는 HTTP 메서드입니다."),
    /** 지원하지 않는 Content-Type */
    UNSUPPORTED_MEDIA_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "지원하지 않는 Content-Type입니다."),
    /** 중복된 리소스 (DB Unique 제약 조건 위반 등) */
    DUPLICATE_RESOURCE(HttpStatus.CONFLICT, "이미 존재하는 리소스입니다."),
    /** 파일 업로드 용량 초과 */
    FILE_SIZE_EXCEEDED(HttpStatus.PAYLOAD_TOO_LARGE, "파일 크기가 허용 범위를 초과했습니다."),

    // ========================
    // 인증 (Auth)
    // ========================
    /** 인증되지 않은 접근 */
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "인증이 필요합니다."),
    /** 접근 권한 없음 */
    FORBIDDEN(HttpStatus.FORBIDDEN, "접근 권한이 없습니다."),
    /** 유효하지 않은 JWT (서명 오류, 형식 오류 등) */
    INVALID_TOKEN(HttpStatus.UNAUTHORIZED, "유효하지 않은 토큰입니다."),
    /** 만료된 JWT */
    EXPIRED_TOKEN(HttpStatus.UNAUTHORIZED, "만료된 토큰입니다."),
    /** Redis에 Refresh Token 없음 (로그아웃 상태 또는 만료) */
    REFRESH_TOKEN_NOT_FOUND(HttpStatus.UNAUTHORIZED, "Refresh Token이 존재하지 않습니다."),
    /** 지원하지 않는 OAuth 제공자 */
    OAUTH_PROVIDER_NOT_SUPPORTED(HttpStatus.BAD_REQUEST, "지원하지 않는 소셜 로그인 제공자입니다."),
    /** OAuth 제공자에서 이메일을 제공하지 않음 */
    OAUTH_EMAIL_NOT_PROVIDED(HttpStatus.BAD_REQUEST, "소셜 계정에서 이메일 정보를 가져올 수 없습니다."),
    /** OAuth 토큰이 유효하지 않음 */
    OAUTH_TOKEN_INVALID(HttpStatus.UNAUTHORIZED, "유효하지 않은 소셜 로그인 토큰입니다."),

    // ========================
    // 회원 (User)
    // ========================
    /** 존재하지 않는 회원 */
    USER_NOT_FOUND(HttpStatus.NOT_FOUND, "존재하지 않는 회원입니다."),
    /** 잘못된 PIN 번호 */
    INVALID_PIN(HttpStatus.UNAUTHORIZED, "잘못된 PIN 번호입니다."),
    /** PIN이 설정되지 않은 상태 */
    PIN_NOT_SET(HttpStatus.FORBIDDEN, "PIN 번호가 설정되지 않았습니다."),

    // ========================
    // 프로필 (Profile)
    // ========================
    /** 존재하지 않는 프로필 */
    PROFILE_NOT_FOUND(HttpStatus.NOT_FOUND, "존재하지 않는 프로필입니다."),
    /** 프로필 개수 초과 */
    PROFILE_LIMIT_EXCEEDED(HttpStatus.BAD_REQUEST, "프로필은 최대 4개까지 생성할 수 있습니다."),

    // ========================
    // 캐릭터 (Character)
    // ========================
    /** 존재하지 않는 캐릭터 */
    CHARACTER_NOT_FOUND(HttpStatus.NOT_FOUND, "존재하지 않는 캐릭터입니다."),
    CHARACTER_DAILY_LIMIT_EXCEEDED(HttpStatus.TOO_MANY_REQUESTS, "오늘 만들 수 있는 캐릭터를 모두 만들었어요."),
    OBJECT_CANDIDATE_NOT_FOUND(HttpStatus.NOT_FOUND, "존재하지 않는 객체 후보입니다."),
    OBJECT_CANDIDATE_IMAGE_NOT_FOUND(HttpStatus.NOT_FOUND, "객체 후보 이미지를 찾을 수 없습니다."),
    FACE_STYLE_NOT_FOUND(HttpStatus.NOT_FOUND, "캐릭터 성격에 맞는 얼굴 스타일을 찾을 수 없습니다."),
    FACE_ASSET_NOT_FOUND(HttpStatus.NOT_FOUND, "기본 표정 파츠를 찾을 수 없습니다."),
    CHARACTER_IMAGE_STORAGE_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "캐릭터 이미지 저장 중 오류가 발생했습니다."),
    CHARACTER_THUMBNAIL_GENERATION_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "캐릭터 썸네일 생성 중 오류가 발생했습니다."),
    DEFAULT_CHARACTER_CREATION_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "기본 캐릭터 생성 중 오류가 발생했습니다."),
    /** 사물 이미지 파일 누락 */
    OBJECT_IMAGE_FILE_REQUIRED(HttpStatus.BAD_REQUEST, "이미지 파일은 필수입니다."),
    /** 지원하지 않는 사물 이미지 파일 형식 */
    UNSUPPORTED_OBJECT_IMAGE_CONTENT_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "지원하지 않는 이미지 형식입니다."),
    /** 사물 이미지 파일 읽기 실패 */
    OBJECT_IMAGE_FILE_READ_FAILED(HttpStatus.BAD_REQUEST, "이미지 파일을 읽을 수 없습니다."),
    /** 사물 후보 임시 저장 실패 */
    OBJECT_CANDIDATE_STORAGE_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "사물 이미지 후보 저장 중 오류가 발생했습니다."),
    /** 히든 프롬프트 개수 초과 */
    HIDDEN_PROMPT_LIMIT_EXCEEDED(HttpStatus.BAD_REQUEST, "히든 프롬프트는 최대 10개까지 생성 가능합니다."),
    /** 존재하지 않는 히든 프롬프트 */
    HIDDEN_PROMPT_NOT_FOUND(HttpStatus.NOT_FOUND, "존재하지 않는 히든 프롬프트입니다."),

    // ========================
    // 채팅 (Chat)
    // ========================
    /** 존재하지 않는 채팅 세션 */
    CHAT_SESSION_NOT_FOUND(HttpStatus.NOT_FOUND, "존재하지 않는 채팅 세션입니다."),
    /** 이미 종료된 채팅 세션 */
    CHAT_SESSION_ALREADY_ENDED(HttpStatus.BAD_REQUEST, "이미 종료된 대화 세션입니다."),
    /** 대화 리포트 조회 불가 상태 */
    CHAT_SESSION_REPORT_NOT_READY(HttpStatus.BAD_REQUEST, "종료되지 않은 대화 세션은 리포트를 조회할 수 없습니다."),
    /** 음성 파일 누락 */
    CHAT_AUDIO_FILE_REQUIRED(HttpStatus.BAD_REQUEST, "음성 파일은 필수입니다."),
    /** 지원하지 않는 음성 파일 형식 */
    UNSUPPORTED_AUDIO_CONTENT_TYPE(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "지원하지 않는 음성 파일 형식입니다."),
    /** 음성 파일 읽기 실패 */
    CHAT_AUDIO_FILE_READ_FAILED(HttpStatus.BAD_REQUEST, "음성 파일을 읽을 수 없습니다."),
    /** AI 서버 연결 실패 */
    AI_SERVER_CONNECTION_FAILED(HttpStatus.SERVICE_UNAVAILABLE, "AI 서버에 연결할 수 없습니다."),
    /** AI 서버 응답 시간 초과 */
    AI_SERVER_TIMEOUT(HttpStatus.GATEWAY_TIMEOUT, "AI 서버 응답 시간이 초과되었습니다."),
    /** AI 서버 응답 처리 실패 */
    AI_SERVER_RESPONSE_ERROR(HttpStatus.BAD_GATEWAY, "AI 서버 응답 처리 중 오류가 발생했습니다."),
    /** TTS 제공자 요청 한도 초과 */
    AI_TTS_RATE_LIMITED(HttpStatus.SERVICE_UNAVAILABLE, "음성 생성 요청이 많아 잠시 지연되고 있습니다. 잠시 후 다시 시도해주세요."),
    /** AI 채팅 메시지 처리 실패 */
    AI_CHAT_MESSAGE_PROCESSING_FAILED(HttpStatus.BAD_GATEWAY, "AI 채팅 메시지 처리 중 오류가 발생했습니다."),
    /** AI 대화 요약 처리 실패 */
    AI_CHAT_SUMMARY_PROCESSING_FAILED(HttpStatus.BAD_GATEWAY, "AI 대화 요약 처리 중 오류가 발생했습니다."),
    /** SSE 연결 실패 */
    SSE_CONNECTION_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "SSE 연결에 실패했습니다."),
    /** SSE 데이터 전송 실패 */
    SSE_SEND_ERROR(HttpStatus.INTERNAL_SERVER_ERROR, "SSE 데이터 전송에 실패했습니다."),

    // ========================
    // 보고서 (Report)
    // ========================
    /** AI 보고서 생성 실패 */
    AI_REPORT_GENERATION_FAILED(HttpStatus.BAD_GATEWAY, "AI 보고서 생성 중 오류가 발생했습니다."),
    /** 존재하지 않는 보고서 */
    REPORT_NOT_FOUND(HttpStatus.NOT_FOUND, "존재하지 않는 보고서입니다."),

    // ========================
    // SmartThings
    // ========================
    SMARTTHINGS_CONFIG_MISSING(HttpStatus.INTERNAL_SERVER_ERROR, "스마트싱스 설정이 누락되었습니다."),
    SMARTTHINGS_NOT_CONNECTED(HttpStatus.BAD_REQUEST, "스마트싱스가 연동되지 않았습니다."),
    SMARTTHINGS_DEVICE_NOT_FOUND(HttpStatus.NOT_FOUND, "스마트싱스 기기를 찾을 수 없습니다."),
    SMARTTHINGS_DEFAULT_LIGHT_NOT_FOUND(HttpStatus.NOT_FOUND, "기본 스마트싱스 조명을 찾을 수 없습니다."),
    SMARTTHINGS_INVALID_COMMAND(HttpStatus.BAD_REQUEST, "스마트싱스 명령이 올바르지 않습니다."),
    SMARTTHINGS_API_REQUEST_FAILED(HttpStatus.BAD_GATEWAY, "스마트싱스 API 요청에 실패했습니다."),
    SMARTTHINGS_API_CONNECTION_FAILED(HttpStatus.SERVICE_UNAVAILABLE, "스마트싱스 API에 연결할 수 없습니다."),
    SMARTTHINGS_TOKEN_CRYPTO_FAILED(HttpStatus.INTERNAL_SERVER_ERROR, "스마트싱스 토큰 암호화에 실패했습니다.");

    /** HTTP 상태 코드 */
    private final HttpStatus httpStatus;
    /** 클라이언트에 전달할 에러 메시지 */
    private final String message;

    /**
     * HTTP 상태 코드를 int 값으로 반환합니다.
     *
     * @return HTTP 상태 코드 정수 값
     */
    public int getStatusValue() {
        return httpStatus.value();
    }
}

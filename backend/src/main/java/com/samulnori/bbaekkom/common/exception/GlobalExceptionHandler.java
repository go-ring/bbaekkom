package com.samulnori.bbaekkom.common.exception;

import com.samulnori.bbaekkom.common.dto.ApiResponse;
import jakarta.validation.ConstraintViolationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

/**
 * 애플리케이션 전역 예외 처리 핸들러.
 * 발생한 예외를 잡아 {@link ApiResponse} 형식의 JSON 응답으로 변환합니다.
 */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

        // ========================
        // 비즈니스 예외
        // ========================

        /**
         * 커스텀 비즈니스 예외({@link BbaekkomException}) 처리.
         * 도메인 서비스에서 발생하는 예측 가능한 비즈니스 예외를 처리합니다.
         *
         * @param e 발생한 BbaekkomException
         * @return 에러 코드에 맞는 HTTP 상태와 메시지를 담은 ApiResponse
         */
        @ExceptionHandler(BbaekkomException.class)
        public ResponseEntity<ApiResponse<?>> handleBbaekkomException(BbaekkomException e) {
                ErrorCode errorCode = e.getErrorCode();
                log.warn("[BbaekkomException] {}: {}", errorCode.name(), errorCode.getMessage());
                return ResponseEntity
                                .status(errorCode.getHttpStatus())
                                .body(ApiResponse.error(errorCode.getStatusValue(), errorCode.getMessage()));
        }

        // ========================
        // 유효성 검사 예외
        // ========================

        /**
         * @RequestBody 유효성 검사 실패 예외({@link MethodArgumentNotValidException}) 처리.
         *              {@code @Valid} 사용 시 요청 바디 검증 실패 시 발생합니다.
         *
         * @param e 발생한 MethodArgumentNotValidException
         * @return 400 Bad Request와 첫 번째 유효성 검사 실패 메시지를 담은 ApiResponse
         */
        @ExceptionHandler(MethodArgumentNotValidException.class)
        public ResponseEntity<ApiResponse<?>> handleValidationException(MethodArgumentNotValidException e) {
                String message = e.getBindingResult().getFieldErrors().stream()
                                .findFirst()
                                .map(fieldError -> fieldError.getField() + ": " + fieldError.getDefaultMessage())
                                .orElse(ErrorCode.INVALID_INPUT_VALUE.getMessage());
                log.warn("[ValidationException] {}", message);
                return ResponseEntity
                                .status(HttpStatus.BAD_REQUEST)
                                .body(ApiResponse.error(HttpStatus.BAD_REQUEST.value(), message));
        }

        /**
         * @PathVariable, @RequestParam 유효성 검사 실패
         * 예외({@link ConstraintViolationException}) 처리.
         * 클래스 레벨에 {@code @Validated}가 있을 때 경로 변수나 쿼리 파라미터 검증 실패 시 발생합니다.
         *
         * @param e 발생한 ConstraintViolationException
         * @return 400 Bad Request와 첫 번째 제약 조건 위반 메시지를 담은 ApiResponse
         */
        @ExceptionHandler(ConstraintViolationException.class)
        public ResponseEntity<ApiResponse<?>> handleConstraintViolationException(ConstraintViolationException e) {
                String message = e.getConstraintViolations().stream()
                                .findFirst()
                                .map(violation -> violation.getPropertyPath() + ": " + violation.getMessage())
                                .orElse(ErrorCode.INVALID_INPUT_VALUE.getMessage());
                log.warn("[ConstraintViolationException] {}", message);
                return ResponseEntity
                                .status(HttpStatus.BAD_REQUEST)
                                .body(ApiResponse.error(HttpStatus.BAD_REQUEST.value(), message));
        }

        // ========================
        // HTTP 요청 형식 예외
        // ========================

        /**
         * 요청 바디 역직렬화 실패 예외({@link HttpMessageNotReadableException}) 처리.
         * JSON 형식이 잘못되었거나 필드 타입이 맞지 않을 때 발생합니다.
         *
         * @param e 발생한 HttpMessageNotReadableException
         * @return 400 Bad Request를 담은 ApiResponse
         */
        @ExceptionHandler(HttpMessageNotReadableException.class)
        public ResponseEntity<ApiResponse<?>> handleHttpMessageNotReadableException(HttpMessageNotReadableException e) {
                log.warn("[HttpMessageNotReadableException] {}", e.getMessage());
                return ResponseEntity
                                .status(HttpStatus.BAD_REQUEST)
                                .body(ApiResponse.error(HttpStatus.BAD_REQUEST.value(),
                                                ErrorCode.INVALID_INPUT_VALUE.getMessage()));
        }

        /**
         * 경로 변수 타입 불일치 예외({@link MethodArgumentTypeMismatchException}) 처리.
         * 예: Long 타입 PathVariable에 문자열이 들어올 때 발생합니다.
         *
         * @param e 발생한 MethodArgumentTypeMismatchException
         * @return 400 Bad Request와 불일치 파라미터 정보를 담은 ApiResponse
         */
        @ExceptionHandler(MethodArgumentTypeMismatchException.class)
        public ResponseEntity<ApiResponse<?>> handleMethodArgumentTypeMismatchException(
                        MethodArgumentTypeMismatchException e) {
                String message = e.getName() + ": 올바르지 않은 타입의 값입니다.";
                log.warn("[MethodArgumentTypeMismatchException] {}", message);
                return ResponseEntity
                                .status(HttpStatus.BAD_REQUEST)
                                .body(ApiResponse.error(HttpStatus.BAD_REQUEST.value(), message));
        }

        /**
         * 필수 요청 파라미터 누락 예외({@link MissingServletRequestParameterException}) 처리.
         * 필수 {@code @RequestParam}이 요청에 포함되지 않을 때 발생합니다.
         *
         * @param e 발생한 MissingServletRequestParameterException
         * @return 400 Bad Request와 누락된 파라미터 정보를 담은 ApiResponse
         */
        @ExceptionHandler(MissingServletRequestParameterException.class)
        public ResponseEntity<ApiResponse<?>> handleMissingServletRequestParameterException(
                        MissingServletRequestParameterException e) {
                String message = e.getParameterName() + ": 필수 요청 파라미터가 누락되었습니다.";
                log.warn("[MissingServletRequestParameterException] {}", message);
                return ResponseEntity
                                .status(HttpStatus.BAD_REQUEST)
                                .body(ApiResponse.error(HttpStatus.BAD_REQUEST.value(), message));
        }

        /**
         * 필수 multipart 요청 파트 누락 예외({@link MissingServletRequestPartException}) 처리.
         *
         * @param e 발생한 MissingServletRequestPartException
         * @return 400 Bad Request를 담은 ApiResponse
         */
        @ExceptionHandler(MissingServletRequestPartException.class)
        public ResponseEntity<ApiResponse<?>> handleMissingServletRequestPartException(
                        MissingServletRequestPartException e) {
                String message = e.getRequestPartName() + ": 필수 요청 파트가 누락되었습니다.";
                log.warn("[MissingServletRequestPartException] {}", message);
                return ResponseEntity
                                .status(HttpStatus.BAD_REQUEST)
                                .body(ApiResponse.error(HttpStatus.BAD_REQUEST.value(), message));
        }

        /**
         * 지원하지 않는 Content-Type 예외({@link HttpMediaTypeNotSupportedException}) 처리.
         *
         * @param e 발생한 HttpMediaTypeNotSupportedException
         * @return 415 Unsupported Media Type을 담은 ApiResponse
         */
        @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
        public ResponseEntity<ApiResponse<?>> handleHttpMediaTypeNotSupportedException(
                        HttpMediaTypeNotSupportedException e) {
                log.warn("[HttpMediaTypeNotSupportedException] {}", e.getMessage());
                return ResponseEntity
                                .status(HttpStatus.UNSUPPORTED_MEDIA_TYPE)
                                .body(ApiResponse.error(HttpStatus.UNSUPPORTED_MEDIA_TYPE.value(),
                                                ErrorCode.UNSUPPORTED_MEDIA_TYPE.getMessage()));
        }

        /**
         * 지원하지 않는 HTTP 메서드 예외({@link HttpRequestMethodNotSupportedException}) 처리.
         * 예: GET 전용 엔드포인트에 POST 요청이 들어올 때 발생합니다.
         *
         * @param e 발생한 HttpRequestMethodNotSupportedException
         * @return 405 Method Not Allowed를 담은 ApiResponse
         */
        @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
        public ResponseEntity<ApiResponse<?>> handleHttpRequestMethodNotSupportedException(
                        HttpRequestMethodNotSupportedException e) {
                log.warn("[HttpRequestMethodNotSupportedException] {}", e.getMessage());
                return ResponseEntity
                                .status(HttpStatus.METHOD_NOT_ALLOWED)
                                .body(ApiResponse.error(HttpStatus.METHOD_NOT_ALLOWED.value(),
                                                ErrorCode.METHOD_NOT_ALLOWED.getMessage()));
        }

        // ========================
        // 데이터베이스 예외
        // ========================

        /**
         * DB 제약 조건 위반 예외({@link DataIntegrityViolationException}) 처리.
         * Unique 제약 조건 위반(중복 이메일 등) 또는 Not Null 위반 시 발생합니다.
         *
         * @param e 발생한 DataIntegrityViolationException
         * @return 409 Conflict를 담은 ApiResponse
         */
        @ExceptionHandler(DataIntegrityViolationException.class)
        public ResponseEntity<ApiResponse<?>> handleDataIntegrityViolationException(DataIntegrityViolationException e) {
                log.warn("[DataIntegrityViolationException] {}", e.getMessage());
                return ResponseEntity
                                .status(HttpStatus.CONFLICT)
                                .body(ApiResponse.error(HttpStatus.CONFLICT.value(),
                                                ErrorCode.DUPLICATE_RESOURCE.getMessage()));
        }

        // ========================
        // 파일 업로드 예외
        // ========================

        /**
         * 파일 업로드 용량 초과 예외({@link MaxUploadSizeExceededException}) 처리.
         * application.yml에 설정된 최대 업로드 크기를 초과할 때 발생합니다.
         *
         * @param e 발생한 MaxUploadSizeExceededException
         * @return 413 Payload Too Large를 담은 ApiResponse
         */
        @ExceptionHandler(MaxUploadSizeExceededException.class)
        public ResponseEntity<ApiResponse<?>> handleMaxUploadSizeExceededException(MaxUploadSizeExceededException e) {
                log.warn("[MaxUploadSizeExceededException] {}", e.getMessage());
                return ResponseEntity
                                .status(HttpStatus.PAYLOAD_TOO_LARGE)
                                .body(ApiResponse.error(HttpStatus.PAYLOAD_TOO_LARGE.value(),
                                                ErrorCode.FILE_SIZE_EXCEEDED.getMessage()));
        }

        // ========================
        // 보안 예외
        // ========================

        /**
         * Spring Security 접근 권한 없음 예외({@link AccessDeniedException}) 처리.
         * 인증은 되었으나 해당 리소스에 접근 권한이 없을 때 발생합니다.
         *
         * @param e 발생한 AccessDeniedException
         * @return 403 Forbidden을 담은 ApiResponse
         */
        @ExceptionHandler(AccessDeniedException.class)
        public ResponseEntity<ApiResponse<?>> handleAccessDeniedException(AccessDeniedException e) {
                log.warn("[AccessDeniedException] {}", e.getMessage());
                return ResponseEntity
                                .status(HttpStatus.FORBIDDEN)
                                .body(ApiResponse.error(HttpStatus.FORBIDDEN.value(),
                                                ErrorCode.FORBIDDEN.getMessage()));
        }

        @ExceptionHandler(AsyncRequestNotUsableException.class)
        public void handleAsyncRequestNotUsableException(AsyncRequestNotUsableException e) {
                log.debug("[AsyncRequestNotUsableException] client connection is already closed: {}", e.getMessage());
        }

        // ========================
        // 최후 방어선
        // ========================

        /**
         * 처리되지 않은 모든 예외({@link Exception}) 처리.
         * 예측하지 못한 서버 내부 오류를 잡는 최후의 방어선입니다.
         *
         * @param e 발생한 Exception
         * @return 500 Internal Server Error를 담은 ApiResponse
         */
        @ExceptionHandler(Exception.class)
        public ResponseEntity<ApiResponse<?>> handleException(Exception e) {
                log.error("[UnhandledException] {}", e.getMessage(), e);
                return ResponseEntity
                                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                                .body(ApiResponse.error(
                                                HttpStatus.INTERNAL_SERVER_ERROR.value(),
                                                ErrorCode.INTERNAL_SERVER_ERROR.getMessage()));
        }
}

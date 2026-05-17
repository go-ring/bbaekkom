from typing import Any, Optional

class BaseAppException(Exception):
    """
    모든 커스텀 예외의 부모 클래스
    """
    def __init__(
        self,
        message: str,
        status_code: int = 500,
        error_code: str = "INTERNAL_SERVER_ERROR",
        data: Optional[dict[str, Any]] = None
    ):
        self.message = message
        self.status_code = status_code
        self.error_code = error_code
        self.data = data
        super().__init__(self.message)

class LLMException(BaseAppException):
    """
    외부 AI API (OpenAI, Gemini 등) 연동 에러
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=502,
            error_code="LLM_SERVICE_ERROR",
            data=data
        )

class ChatSessionContextNotFoundException(BaseAppException):
    """
    Redis에 저장된 대화 세션 컨텍스트를 찾을 수 없을 때 발생하는 예외입니다.
    """
    def __init__(self, chat_session_id: int):
        super().__init__(
            message="세션 컨텍스트를 찾을 수 없습니다.",
            status_code=404,
            error_code="CHAT_SESSION_CONTEXT_NOT_FOUND",
            data={"chat_session_id": chat_session_id}
        )

class ChatSessionNotFoundException(BaseAppException):
    """
    PostgreSQL에 저장된 대화 세션을 찾을 수 없을 때 발생하는 예외입니다.
    """
    def __init__(self, chat_session_id: int):
        super().__init__(
            message="대화 세션을 찾을 수 없습니다.",
            status_code=404,
            error_code="CHAT_SESSION_NOT_FOUND",
            data={"chat_session_id": chat_session_id}
        )

class ChatRedisException(BaseAppException):
    """
    Redis에 대화 세션 컨텍스트를 저장, 조회, 삭제하는 중 발생하는 예외입니다.
    """
    def __init__(self, message: str = "세션 컨텍스트 처리 중 Redis 오류가 발생했습니다.", data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=502,
            error_code="CHAT_REDIS_ERROR",
            data=data
        )

class ChatDatabaseException(BaseAppException):
    """
    PostgreSQL에 대화 세션 또는 메시지를 저장, 조회, 갱신하는 중 발생하는 예외입니다.
    """
    def __init__(self, message: str = "대화 데이터 처리 중 오류가 발생했습니다.", data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=502,
            error_code="CHAT_DATABASE_ERROR",
            data=data
        )

class ChatSmartThingsParseException(BaseAppException):
    """
    smartThings form 파라미터를 SmartThingsContext로 파싱하는 중 발생하는 예외입니다.
    """
    def __init__(self, raw: str | None = None):
        super().__init__(
            message="smartThings 파라미터를 파싱할 수 없습니다.",
            status_code=400,
            error_code="CHAT_SMART_THINGS_PARSE_ERROR",
            data={"raw": raw},
        )


class ChatSmartThingsProfileException(BaseAppException):
    """
    SmartThings 프로필 매핑에 해당 emotion 항목이 없거나 커맨드가 비어 있을 때 발생하는 예외입니다.
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=500,
            error_code="CHAT_SMART_THINGS_PROFILE_ERROR",
            data=data,
        )


class ChatSummaryGenerationException(BaseAppException):
    """
    대화 세션 종료 시 보호자용 요약을 생성하는 중 발생하는 예외입니다.
    """
    def __init__(self, message: str = "대화 요약 생성 중 오류가 발생했습니다.", data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=502,
            error_code="CHAT_SUMMARY_GENERATION_ERROR",
            data=data
        )

class ChatValidationException(BaseAppException):
    """
    대화 세션 API 요청 데이터 또는 처리 상태가 올바르지 않을 때 발생하는 예외입니다.
    """
    def __init__(
        self,
        message: str,
        error_code: str = "CHAT_VALIDATION_ERROR",
        data: Optional[dict[str, Any]] = None
    ):
        super().__init__(
            message=message,
            status_code=400,
            error_code=error_code,
            data=data
        )

class STTValidationException(BaseAppException):
    """
    STT 요청 오디오가 올바르지 않을 때 발생하는 예외입니다.
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=400,
            error_code="STT_VALIDATION_ERROR",
            data=data
        )

class STTModelException(BaseAppException):
    """
    STT 모델 로드 또는 추론 중 문제가 생겼을 때 발생하는 예외입니다.
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=502,
            error_code="STT_MODEL_ERROR",
            data=data
        )

class TTSValidationException(BaseAppException):
    """
    TTS 요청 데이터가 올바르지 않을 때 발생하는 예외입니다.
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=400,
            error_code="TTS_VALIDATION_ERROR",
            data=data
        )

class TTSProviderException(BaseAppException):
    """
    Gemini TTS 호출 또는 응답 처리 중 문제가 발생했을 때 발생하는 예외입니다.
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=502,
            error_code="TTS_PROVIDER_ERROR",
            data=data
        )

class VisionValidationException(BaseAppException):
    """
    이미지 객체 후보 추출 요청 데이터가 올바르지 않을 때 발생하는 예외입니다.
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=400,
            error_code="VISION_VALIDATION_ERROR",
            data=data
        )

class VisionModelException(BaseAppException):
    """
    이미지 객체 후보 추출 모델 로드 또는 추론 중 문제가 생겼을 때 발생하는 예외입니다.
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=502,
            error_code="VISION_MODEL_ERROR",
            data=data
        )

class ValidationException(BaseAppException):
    """
    비즈니스 로직 검증 에러
    """
    def __init__(self, message: str, data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=400,
            error_code="VALIDATION_ERROR",
            data=data
        )

class NotFoundException(BaseAppException):
    """
    리소스를 찾을 수 없는 경우
    """
    def __init__(self, message: str = "Resource not found", data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=404,
            error_code="NOT_FOUND",
            data=data
        )

class UnauthorizedException(BaseAppException):
    """
    인증 실패 또는 권한 없음
    """
    def __init__(self, message: str = "Unauthorized access", data: Optional[dict[str, Any]] = None):
        super().__init__(
            message=message,
            status_code=401,
            error_code="UNAUTHORIZED",
            data=data
        )

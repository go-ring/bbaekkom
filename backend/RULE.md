# 🤖 Bbaekkom Backend AI Assistant Rules (RULE.md)

> **이 문서는 백엔드 코드 작성 시 AI 어시스턴트가 반드시 준수해야 하는 구체적이고 엄격한 개발 컨벤션 및 제약 조건입니다.** AI는 작업 전 항상 이 문서를 참조하여 코드의 일관성과 구조를 망치지 않도록 해야 합니다.

## 1. 🏗️ 프로젝트 구조 및 환경

- **작업 범위 제한 (Monorepo 구조):** 이 프로젝트는 모노레포 구조이므로, 백엔드 코드는 반드시 **`backend/`** 디렉토리 내부에 작성되어야 합니다. 명시적인 지시가 없는 한 프론트엔드(`frontend/`)나 루트 공통 파일 영역을 절대 수정하지 마세요.
- **서버 용도:** 이 프로젝트는 React Native로 작성된 모바일 앱을 위한 백엔드 서버입니다. 따라서 그에 맞는 API를 작성해야 합니다.
- **REST API:** 모든 API는 RESTful API로 작성되어야 합니다.
- **기술 스택 및 버전**
  - **언어:** Java 21
  - **프레임워크:** Spring Boot 3.5.13
  - **빌드 툴:** Gradle

## 2. ⚙️ 설정 파일 (Configuration) 규칙

- **YAML 사용:** Spring Boot 설정 파일 정의 시 `application.properties` 형식은 생성하거나 사용하지 않으며, 무조건 **`application.yml`** (또는 profile-specific yaml) 기반으로 작성하고 수정해야 합니다.

## 3. 🏛️ 아키텍처 및 비즈니스 로직 규칙 (Layered & DDD)

- **계층형 아키텍처 준수:** 모든 로직은 반드시 `Controller -> Service -> Repository` 계층 흐름을 지켜야 합니다.
- **비즈니스 로직 격리:** 조건문 처리 로직 등 핵심 비즈니스 로직은 **절대 Controller에 작성해서는 안 되며**, 무조건 Service 계층 내부에 존재해야 합니다.
- **도메인 단위 구조 (DDD):** 기능 단위로 패키지를 구성합니다. (예: `domain/user`, `domain/report`) 각 도메인 내부에 `controller`, `service`, `entity`, `repository` 등의 패키지를 생성하여 묶어냅니다.
- **Config:** 설정 파일은 `com.samulnori.bbaekkom.config` 패키지에 생성합니다.

## 4. 🧱 의존성 주입 (Dependency Injection) 컨벤션

- **필드 주입 금지:** 클래스에 의존성을 주입할 때 필드 주입(`@Autowired`)을 절대로 사용하지 마세요.
- **생성자 주입 강제:** 모든 의존성은 불변성(Immutability)을 지니도록 작성하며, 편리함을 위해 Lombok의 **`@RequiredArgsConstructor`** 를 이용한 생성자 주입 방식으로만 작성합니다. (필드는 `private final` 선언)

## 5. 🗄️ JPA Entity 설계 규약

- **지연 로딩(LAZY) 필수:** 모든 연관 관계(`@ManyToOne`, `@OneToOne`)에는 반드시 `fetch = FetchType.LAZY` 속성을 표기하여 N+1 문제를 원천 차단합니다.
- **DB 스키마 강제 매핑:** SQL 테이블에 오타가 존재한다면 사용자에게 반드시 알리고 작업합니다.
- **타입 변환:** `TINYINT(1)` 컬럼은 Java 도메인 상에서 `Boolean` 객체 타입으로 처리합니다.

## 6. 📤 요청/응답(DTO) 컨벤션

- 포괄적인 이름(`xxxDto`) 사용을 금지하며, 입력과 출력 방향에 따라 반드시 **`xxxRequest`, `xxxResponse`** 의 명명 규칙을 적용합니다.
- **최상위 래핑(Wrapping):** 컨트롤러의 모든 응답 반환 값은 `com.samulnori.bbaekkom.common.response`에 있는 **`ApiResponse<T>`** 형식에 담아 내보냅니다.
- **페이지네이션:** 모든 페이지네이션은 `PageResponse<T>` 형식에 담아 내보냅니다. 이 또한 최상위 래핑으로 한 번 더 감싸서 내보냅니다.
- **DTO 불변 객체화:** DTO의 모든 필드는 `private final`로 선언하고 무분별한 Setter를 차단합니다. 생성자 대신 **`@Builder`** 패턴을 사용합니다. 기본 생성자(`@NoArgsConstructor`)는 가급적 사용을 피하거나, 필요 시 `AccessLevel.PROTECTED` 로 봉쇄합니다.
- **명확한 식별자 명명:** Response DTO에서 단순하게 `id`라는 필드명을 사용하지 마세요. 프론트엔드/클라이언트의 혼동을 막기 위해 반드시 `profileId`, `characterId`, `reportId` 등 **어떤 엔티티의 식별자인지 명확하게 알 수 있도록 접두사를 붙여야 합니다.**

## 7. 🗂️ Enum (상수형 데이터) 규칙

- Entity 클래스 내부에 Inline Enum 클래스를 선언하지 마세요.
- DTO 통신 및 비즈니스 간에 재사용되는 Enum 타입은 반드시 **`com.samulnori.bbaekkom.common.enums`** 등의 별도 공통(혹은 명시적 도메인) 패키지 파일로 밖으로 분리해서 관리합니다.

## 8. 🚨 예외 처리 (Exception Handling) 규칙

- **커스텀 예외 베이스 클래스:** 모든 비즈니스 예외는 `com.samulnori.bbaekkom.common.exception.BbaekkomException`을 상속받거나 직접 사용합니다.
- **에러 코드 관리:** 에러 코드는 `com.samulnori.bbaekkom.common.exception.ErrorCode` Enum에 도메인별 섹션으로 추가하여 관리합니다. 새로운 에러 상황이 필요하면 해당 도메인 섹션에 항목을 추가하세요.
- **예외 throw 방식:** Service 계층에서 예외가 필요한 경우 `throw new BbaekkomException(ErrorCode.XXX)` 형태로 사용합니다.
  ```java
  // 올바른 예시
  User user = userRepository.findById(id)
          .orElseThrow(() -> new BbaekkomException(ErrorCode.USER_NOT_FOUND));
  ```

## 9. ✅ 유효성 검사 (Validation) 규칙

- **의존성:** `spring-boot-starter-validation`이 `build.gradle`에 포함되어 있습니다.
- **Request 객체 검증:** Controller에서 `@RequestBody`를 받을 때는 반드시 `@Valid` 어노테이션을 붙여 유효성 검사를 수행합니다.
  ```java
  public ResponseEntity<?> create(@RequestBody @Valid CreateUserRequest request) { ... }
  ```
- **경로/쿼리 파라미터 검증:** `@PathVariable`, `@RequestParam` 검증이 필요한 경우 Controller 클래스에 `@Validated`를 붙입니다.
- **검증 실패 응답:** 유효성 검사 실패 시 `GlobalExceptionHandler`가 자동으로 잡아 `ApiResponse` JSON 형식의 400 Bad Request로 응답합니다. 별도 처리가 필요하지 않습니다.

## 10. 🔐 소유권(권한) 검증 규칙

- **공통 유틸 사용 강제:** API에서 특정 리소스(Profile, Character, ChatSession, Report 등)에 접근할 때, 해당 리소스가 현재 인증된 사용자 소유인지 반드시 **`com.samulnori.bbaekkom.common.util.OwnershipValidator`** 를 통해 검증해야 합니다.
- **검증 위치:** 소유권 검증은 **Service 계층**에서 수행합니다. Controller에서 직접 검증하지 않습니다.
- **에러 응답 기준:**
  - 리소스가 존재하지 않는 경우 → 각 도메인의 `NOT_FOUND` 에러코드
  - 리소스는 존재하지만 소유자가 다른 경우 → `FORBIDDEN` 에러코드
- **사용 방법:**
  - URL에 `profileId`가 포함된 경우: `validateProfileOwner(profileId, userId)` 하나로 해당 프로필 및 하위 리소스 소유권 검증 완료
  - `profileId` 없이 리소스 ID만 있는 경우: 각 리소스 전용 메서드 사용
  ```java
  // profileId가 URL에 있는 경우 (예: /profiles/{profileId}/characters)
  ownershipValidator.validateProfileOwner(profileId, userId);

  // 리소스 ID만 있는 경우
  ownershipValidator.validateCharacterOwner(characterId, userId);
  ownershipValidator.validateChatSessionOwner(chatSessionId, userId);
  ownershipValidator.validateReportOwner(reportId, userId);
  ```

## 11. 💡 기타 주의 사항

- 코드 생성 및 리팩토링 과정에서 남겨진 중요한 주석이나 Javadoc은 특별한 이유가 없다면 함부로 지우지 마세요.
- 데이터베이스 비밀번호나 API Key 등 민감한 인프라 환경 변수는 하드코딩하지 않고, `.env` 파일과 시스템 Spring 설정을 활용해 주입받는 방식을 취하세요.
- 주석은 상세하게 달아주고 메소드별로 Javadoc을 간단한 설명과 @param, @return, @throws를 필요한 것에 한해서 작성하세요.

## 12. AI 서버 통신 DTO 규칙

- FastAPI 등 AI 서버와 통신할 때는 백엔드 클라이언트 응답 포맷으로 `AiApiResponse<T>`를 사용합니다.
- 일반 클라이언트 응답에 사용하는 `ApiResponse<T>`와 AI 서버 응답 DTO를 혼용하지 않습니다.
- `AiApiResponse<T>`는 AI 서버의 공통 응답 구조를 매핑하기 위한 DTO이며, Controller 응답으로 직접 반환하지 않습니다.
- AI 서버 도메인별 응답 데이터는 `AiApiResponse<T>`의 `data` 타입으로 분리해 정의합니다.

```java
AiApiResponse<ChatAiMessageResponse>
```

```java
public class ChatAiMessageResponse {
    private ChatAiUserMessageResponse user;
    private ChatAiAssistantMessageResponse ai;
}
```

- AI 서버 요청/응답 DTO는 해당 도메인의 `client/dto/request`, `client/dto/response` 패키지 하위에 둡니다.
  - 예: `domain/chat/client/dto/request`
  - 예: `domain/chat/client/dto/response`
- AI 서버 통신은 URI 단위로 client/interface를 분리하지 않고, 외부 서버 또는 도메인 단위 client로 관리합니다.
  - 예: `domain/chat/client/ChatAiClient.java`
  - 예: `domain/chat/client/ChatAiHttpClient.java`
- 하나의 도메인에서 같은 AI 서버의 여러 API를 호출하는 경우, 하나의 client 인터페이스와 구현체에 도메인 행위 단위 메서드로 정의합니다.
  - 예: `initializeSession`, `processMessage`, `finalizeSession`
  - 금지 예: `ChatAiInitClient`, `ChatAiMessageClient`, `ChatAiFinalizeClient`처럼 단순 URI별 client를 별도 생성
- 공통 예외 매핑, timeout 판별, AI 공통 응답 검증은 각 메서드마다 중복 구현하지 않습니다. 필요한 경우 helper/component로 분리하거나 같은 구현체 내부 private 공통 메서드로 최소화합니다.
- Service 계층은 WebClient 구현체에 직접 의존하지 않고, 도메인 client 인터페이스에 의존합니다.
- WebClient 설정은 `config` 패키지에서 관리합니다.
- AI 서버 `base-url`, timeout 등 외부 설정은 YAML과 환경 변수로 관리합니다.
- AI 서버 통신 실패, timeout, 응답 매핑 실패는 `BbaekkomException`과 `ErrorCode`로 변환합니다.
- Controller는 AI 서버 DTO를 알지 못해야 합니다.

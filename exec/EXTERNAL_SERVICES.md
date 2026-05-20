# 외부 서비스 정보 문서

본 문서는 빼꼼 프로젝트에서 사용하는 외부 서비스의 가입/설정 정보와 프로젝트 적용 위치를 정리한 문서이다. 실제 키, 시크릿, 토큰 값은 문서에 기록하지 않고 `.env`, `frontend/.env`, Jenkins Credential로 관리한다.

## 1. 외부 서비스 요약

| 구분              | 서비스                      | 사용 위치          | 용도                                  |
| ----------------- | --------------------------- | ------------------ | ------------------------------------- |
| 소셜 인증         | Google OAuth                | Frontend, Backend  | Google 로그인, ID Token 검증          |
| 소셜 인증         | Kakao Login                 | Frontend, Backend  | Kakao 로그인, Access Token 검증       |
| 스토리지          | AWS S3                      | Backend            | 캐릭터/객체 후보 이미지 저장          |
| AI API            | GMS OpenAI Proxy            | AI Server          | 대화 생성, 리포트 분석, 페르소나 생성 |
| 음성 API          | Google Cloud Text-to-Speech | AI Server          | TTS 음성 합성                         |
| 음성 API          | Google Cloud Speech-to-Text | AI Server          | 실시간 음성 인식                      |
| IoT               | Samsung SmartThings         | Backend, AI Server | 기기 OAuth 연결, 기기 조회/제어       |
| 이미지 레지스트리 | Docker Hub                  | Jenkins, Infra     | Backend/AI Docker 이미지 push/pull    |
| CI/CD             | GitLab, Jenkins             | Jenkinsfile        | 소스 clone, MR CI, 운영 배포          |
| SSL               | Let's Encrypt Certbot       | Infra              | 운영 HTTPS 인증서 발급/갱신           |
| 모니터링          | Grafana/Loki/Prometheus     | Infra              | 메트릭/로그 수집 및 시각화            |

## 2. Google OAuth

### 2.1 가입 및 설정

1. Google Cloud Console에서 프로젝트를 생성한다.
2. OAuth 동의 화면을 구성한다.
3. OAuth 2.0 Client ID를 생성한다.
4. Android 앱용 OAuth Client와 Web Client를 발급한다.
5. Web Client ID를 앱과 Backend 검증 값으로 사용한다.

### 2.2 프로젝트 설정값

| 위치            | 변수                   | 설명                                                          |
| --------------- | ---------------------- | ------------------------------------------------------------- |
| `frontend/.env` | `GOOGLE_WEB_CLIENT_ID` | React Native Google Sign-In SDK 설정값                        |
| `.env`          | `GOOGLE_CLIENT_ID`     | Backend에서 Google ID Token의 `aud` 검증에 사용하는 Client ID |

### 2.3 코드 적용 위치

| 파일                                                                                     | 역할                                                      |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `frontend/src/lib/google.ts`                                                             | `GoogleSignin.configure({ webClientId })` 실행            |
| `frontend/src/screens/auth/LoginScreen.tsx`                                              | Google 로그인 후 ID Token을 Backend로 전달                |
| `backend/src/main/java/com/samulnori/bbaekkom/domain/auth/client/GoogleOAuthClient.java` | `https://oauth2.googleapis.com/tokeninfo`로 ID Token 검증 |
| `backend/src/main/resources/application.yml`                                             | `oauth.google.client-id` 프로퍼티 정의                    |

### 2.4 주의사항

- Frontend의 `GOOGLE_WEB_CLIENT_ID`와 Backend의 `GOOGLE_CLIENT_ID`는 같은 Web Client ID를 사용해야 한다.
- Backend는 Google tokeninfo 응답의 `aud` 값이 `GOOGLE_CLIENT_ID`와 일치하지 않으면 로그인 요청을 거부한다.

## 3. Kakao Login

### 3.1 가입 및 설정

1. Kakao Developers에서 애플리케이션을 생성한다.
2. Android 플랫폼을 등록한다.
3. 패키지명과 키 해시를 등록한다.
4. 카카오 로그인 기능을 활성화한다.
5. 동의 항목에서 이메일 제공 권한을 설정한다.
6. Native App Key를 발급받아 `frontend/.env`에 설정한다.

### 3.2 프로젝트 설정값

| 위치            | 변수                   | 설명                                             |
| --------------- | ---------------------- | ------------------------------------------------ |
| `frontend/.env` | `KAKAO_NATIVE_APP_KEY` | Kakao SDK 초기화 및 Android resource 생성에 사용 |

### 3.3 코드 적용 위치

| 파일                                                                                    | 역할                                                                  |
| --------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `frontend/src/lib/kakao.ts`                                                             | `initializeKakaoSDK(KAKAO_NATIVE_APP_KEY)` 실행                       |
| `frontend/android/app/build.gradle`                                                     | `KAKAO_NATIVE_APP_KEY`를 Android string resource와 auth scheme에 주입 |
| `frontend/src/screens/auth/LoginScreen.tsx`                                             | Kakao Access Token을 Backend로 전달                                   |
| `backend/src/main/java/com/samulnori/bbaekkom/domain/auth/client/KakaoOAuthClient.java` | `https://kapi.kakao.com/v2/user/me`로 사용자 이메일 조회              |

### 3.4 주의사항

- `KAKAO_NATIVE_APP_KEY`가 없으면 Android Gradle 빌드가 실패한다.
- Backend는 Kakao Access Token으로 사용자 정보를 조회하며, 이메일이 내려오지 않으면 로그인 요청을 거부한다.

## 4. AWS S3

### 4.1 가입 및 설정

1. AWS 계정을 준비한다.
2. S3 Bucket을 생성한다.
3. Backend 서버에서 접근 가능한 IAM User 또는 Role을 생성한다.
4. 필요한 최소 권한을 부여한다.
   - `s3:PutObject`
   - `s3:GetObject`
   - `s3:DeleteObject`
   - `s3:ListBucket`
5. Access Key와 Secret Key를 발급한다.

### 4.2 프로젝트 설정값

| 위치   | 변수             | 설명                    |
| ------ | ---------------- | ----------------------- |
| `.env` | `S3_ACCESS_KEY`  | AWS Access Key          |
| `.env` | `S3_SECRET_KEY`  | AWS Secret Key          |
| `.env` | `S3_BUCKET_NAME` | 이미지 저장 Bucket 이름 |
| `.env` | `S3_REGION`      | Bucket Region           |

### 4.3 코드 적용 위치

| 파일                                                                                                        | 역할                        |
| ----------------------------------------------------------------------------------------------------------- | --------------------------- |
| `backend/src/main/java/com/samulnori/bbaekkom/config/S3Config.java`                                         | AWS S3 Client Bean 생성     |
| `backend/src/main/java/com/samulnori/bbaekkom/domain/character/service/CharacterImageStorage.java`          | 캐릭터 이미지 저장          |
| `backend/src/main/java/com/samulnori/bbaekkom/domain/objectcandidate/service/ObjectCandidateS3Storage.java` | 객체 후보 이미지 저장       |
| `backend/src/main/resources/application.yml`                                                                | `cloud.aws.*` 프로퍼티 정의 |

### 4.4 주의사항

- S3 키는 서버 환경 변수 또는 Jenkins `env-file`로만 주입한다.
- Bucket 공개 정책은 최소화하고, 애플리케이션에서 필요한 객체 접근 방식에 맞춰 설정한다.

## 5. GMS OpenAI Proxy

### 5.1 가입 및 설정

SSAFY GMS에서 OpenAI 호환 API Key를 발급받는다.

### 5.2 프로젝트 설정값

| 위치                    | 변수                  | 기본값/예시                                                                   | 설명                     |
| ----------------------- | --------------------- | ----------------------------------------------------------------------------- | ------------------------ |
| `.env`                  | `GMS_KEY`             | `(gms_key)`                                                                   | GMS API Key              |
| `ai/app/core/config.py` | `gms_base_url`        | `https://gms.ssafy.io/gmsapi/api.openai.com/v1`                               | OpenAI 호환 API base URL |
| `ai/app/core/config.py` | `gms_model`           | `gpt-4o`                                                                      | 기본 LLM 모델            |
| `ai/app/core/config.py` | `gms_gemini_base_url` | `https://gms.ssafy.io/gmsapi/generativelanguage.googleapis.com/v1beta/models` | Gemini API 프록시 URL    |

### 5.3 코드 적용 위치

| 파일                                          | 역할                         |
| --------------------------------------------- | ---------------------------- |
| `ai/app/domains/chat/generation.py`           | 대화 응답 생성               |
| `ai/app/domains/chat/summary.py`              | 대화 요약                    |
| `ai/app/domains/report_service/modules/*.py`  | 리포트 감정/발달/가이드 분석 |
| `ai/app/domains/character_persona/service.py` | 캐릭터 페르소나 생성         |

### 5.4 주의사항

- `GMS_KEY`가 없으면 AI 서버의 LLM 기반 기능이 실패한다.
- API rate limit과 응답 크기 제한을 고려한다. 일부 서비스는 재시도 로직을 포함한다.

## 6. Google Cloud Text-to-Speech / Speech-to-Text

### 6.1 가입 및 설정

1. Google Cloud 프로젝트를 생성한다.
2. Text-to-Speech API와 Speech-to-Text API를 활성화한다.
3. Service Account를 생성한다.
4. 필요한 API 사용 권한을 부여한다.
5. Service Account JSON Key를 발급한다.
6. JSON 내용을 Base64로 인코딩하여 `.env`에 저장한다.

### 6.2 프로젝트 설정값

| 위치   | 변수                            | 설명                             |
| ------ | ------------------------------- | -------------------------------- |
| `.env` | `GOOGLE_CLOUD_PROJECT`          | Google Cloud Project ID          |
| `.env` | `GOOGLE_CLOUD_REGION`           | `global` 또는 region             |
| `.env` | `GOOGLE_SERVICE_ACCOUNT_BASE64` | Service Account JSON의 Base64 값 |
| `.env` | `CLOUD_TTS_MODEL`               | TTS 모델명                       |
| `.env` | `CLOUD_TTS_LANGUAGE_CODE`       | 예: `ko-KR`                      |
| `.env` | `CLOUD_TTS_DEFAULT_VOICE_NAME`  | 기본 voice 이름                  |
| `.env` | `CLOUD_TTS_AUDIO_ENCODING`      | 예: `MP3`                        |
| `.env` | `CLOUD_TTS_AUDIO_CONTENT_TYPE`  | 예: `audio/mpeg`                 |
| `.env` | `CLOUD_TTS_SAMPLE_RATE_HERTZ`   | 예: `24000`                      |

### 6.3 코드 적용 위치

| 파일                                       | 역할                                              |
| ------------------------------------------ | ------------------------------------------------- |
| `ai/app/domains/tts/service.py`            | Google Cloud Text-to-Speech 호출                  |
| `ai/app/domains/chat/preview_streaming.py` | Google Cloud Speech-to-Text streaming client 생성 |
| `ai/app/core/config.py`                    | Google Cloud 관련 환경 변수 로드                  |

### 6.4 주의사항

- `GOOGLE_SERVICE_ACCOUNT_BASE64`는 JSON 파일 자체가 아니라 Base64 문자열이다.
- TTS는 429 rate limit과 safety block에 대한 재시도/예외 처리를 포함한다.
- Region이 `global`이면 `texttospeech.googleapis.com`, 그 외에는 `{region}-texttospeech.googleapis.com` 엔드포인트를 사용한다.

## 7. Samsung SmartThings

### 7.1 가입 및 설정

1. SmartThings Developer Workspace에서 프로젝트 또는 앱을 생성한다.
2. OAuth Client ID와 Client Secret을 발급한다.
3. Redirect URI를 등록한다.
4. 앱에서 사용할 기기 조회/제어 권한 scope를 설정한다.
5. Backend `.env`에 SmartThings 설정값을 주입한다.

### 7.2 프로젝트 설정값

| 위치   | 변수                              | 기본값/예시                                   |
| ------ | --------------------------------- | --------------------------------------------- |
| `.env` | `SMARTTHINGS_API_BASE_URL`        | `https://api.smartthings.com`                 |
| `.env` | `SMARTTHINGS_AUTH_BASE_URL`       | `https://api.smartthings.com/oauth/authorize` |
| `.env` | `SMARTTHINGS_TOKEN_URL`           | `https://api.smartthings.com/oauth/token`     |
| `.env` | `SMARTTHINGS_CLIENT_ID`           | SmartThings OAuth Client ID                   |
| `.env` | `SMARTTHINGS_CLIENT_SECRET`       | SmartThings OAuth Client Secret               |
| `.env` | `SMARTTHINGS_REDIRECT_URI`        | SmartThings 개발자 콘솔에 등록한 Redirect URI |
| `.env` | `SMARTTHINGS_APP_REDIRECT_URI`    | 앱 복귀용 Redirect URI                        |
| `.env` | `SMARTTHINGS_TOKEN_SECRET`        | 토큰 암호화용 32자 이상 Secret                |
| `.env` | `SMARTTHINGS_CONNECT_TIMEOUT_MS`  | 기본 `3000`                                   |
| `.env` | `SMARTTHINGS_RESPONSE_TIMEOUT_MS` | 기본 `10000`                                  |

### 7.3 코드 적용 위치

| 파일                                                                                                    | 역할                                                 |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| `backend/src/main/resources/application.yml`                                                            | `smartthings.*` 프로퍼티 정의                        |
| `backend/src/main/java/com/samulnori/bbaekkom/domain/smartthings/config/SmartThingsProperties.java`     | 설정값 바인딩                                        |
| `backend/src/main/java/com/samulnori/bbaekkom/domain/smartthings/client/SmartThingsHttpClient.java`     | OAuth 토큰 교환/갱신, 기기 목록/상태 조회, 명령 실행 |
| `backend/src/main/java/com/samulnori/bbaekkom/domain/smartthings/controller/SmartThingsController.java` | SmartThings API 엔드포인트                           |
| `ai/app/domains/chat/prompts.py`                                                                        | 대화 중 SmartThings 명령 생성 규칙                   |

### 7.4 사용 API

| API                                    | 용도                                        |
| -------------------------------------- | ------------------------------------------- |
| `POST /oauth/token`                    | authorization code 교환, refresh token 갱신 |
| `GET /v1/devices`                      | 사용자 기기 목록 조회                       |
| `GET /v1/devices/{deviceId}/status`    | 기기 상태 조회                              |
| `POST /v1/devices/{deviceId}/commands` | 기기 명령 실행                              |

## 8. Docker Hub

### 8.1 가입 및 설정

1. Docker Hub 계정을 생성한다.
2. Jenkins에서 사용할 Access Token을 생성한다.
3. Jenkins Credential에 `dockerhub-token`으로 등록한다.
4. `.env` 또는 Jenkins 환경에 `DOCKER_HUB_USERNAME`을 설정한다.

### 8.2 프로젝트 설정값

| 위치               | 변수/Credential       | 설명                                    |
| ------------------ | --------------------- | --------------------------------------- |
| `.env`             | `DOCKER_HUB_USERNAME` | Docker Hub 사용자명                     |
| Jenkins Credential | `dockerhub-token`     | Docker Hub username/password 또는 token |

### 8.3 이미지 이름

| 모듈    | 이미지                                           |
| ------- | ------------------------------------------------ |
| Backend | `${DOCKER_HUB_USERNAME}/bbaekkom-backend:latest` |
| AI      | `${DOCKER_HUB_USERNAME}/bbaekkom-ai:latest`      |

### 8.4 코드 적용 위치

| 파일                               | 역할                            |
| ---------------------------------- | ------------------------------- |
| `Jenkinsfile-backend`              | Backend Docker image build/push |
| `Jenkinsfile-ai`                   | AI Docker image build/push      |
| `infra/docker-compose-backend.yml` | Backend 운영 이미지 pull        |
| `infra/docker-compose-ai.yml`      | AI 운영 이미지 pull             |

## 9. GitLab / Jenkins

### 9.1 GitLab

| 항목        | 값                                               |
| ----------- | ------------------------------------------------ |
| 저장소      | `https://lab.ssafy.com/s14-final/S14P31B108.git` |
| MR CI       | `Jenkinsfile-backend-ci`                         |
| 배포 트리거 | Jenkins Pipeline                                 |

### 9.2 Jenkins Credential

| Credential ID               | 용도                  |
| --------------------------- | --------------------- |
| `gitlab-clone-token`        | GitLab 저장소 clone   |
| `dockerhub-token`           | Docker Hub 로그인     |
| `backend-server-ssh-key`    | Backend 운영 서버 SSH |
| `backend-server-ip`         | Backend 운영 서버 IP  |
| `ai-server-ssh-key`         | AI 운영 서버 SSH      |
| `ai-server-ip`              | AI 운영 서버 IP       |
| `monitoring-server-ssh-key` | Monitoring 서버 SSH   |
| `monitoring-server-ip`      | Monitoring 서버 IP    |
| `env-file`                  | 운영 `.env` 파일      |

### 9.3 Jenkinsfile

| 파일                     | 역할                                                     |
| ------------------------ | -------------------------------------------------------- |
| `Jenkinsfile-backend-ci` | MR 대상 브랜치가 `develop`일 때 Backend Gradle 빌드 검증 |
| `Jenkinsfile-backend`    | Backend Docker build/push, 운영 서버 배포, health check  |
| `Jenkinsfile-ai`         | AI Docker build/push, 운영 서버 배포, health check       |
| `Jenkinsfile-monitoring` | Monitoring 서버 배포                                     |

## 10. Let's Encrypt Certbot

### 10.1 사용 목적

운영 Backend 서버의 HTTPS 인증서 발급 및 갱신에 사용한다.

### 10.2 프로젝트 설정값

| 위치                       | 변수            | 설명                                               |
| -------------------------- | --------------- | -------------------------------------------------- |
| `.env`                     | `CERTBOT_EMAIL` | 인증서 발급/갱신 알림 이메일                       |
| `infra/nginx/default.conf` | `server_name`   | 운영 도메인 `bbaekkom.cloud`, `www.bbaekkom.cloud` |

### 10.3 코드 적용 위치

| 파일                               | 역할                                          |
| ---------------------------------- | --------------------------------------------- |
| `infra/init-letsencrypt.sh`        | 최초 인증서 발급                              |
| `infra/docker-compose-backend.yml` | `certbot/certbot` 컨테이너로 12시간마다 갱신  |
| `infra/nginx/default.conf`         | HTTP challenge 경로 및 HTTPS 인증서 경로 설정 |

### 10.4 주의사항

- 도메인 DNS가 운영 서버 IP를 바라봐야 인증서 발급이 가능하다.
- `/.well-known/acme-challenge/` 경로는 HTTP로 접근 가능해야 한다.

## 11. Grafana / Prometheus / Loki

### 11.1 사용 목적

Backend 메트릭과 Docker 로그를 수집하고 Grafana에서 시각화한다.

### 11.2 프로젝트 설정값

| 위치   | 변수                     | 설명                   |
| ------ | ------------------------ | ---------------------- |
| `.env` | `GRAFANA_ADMIN_PASSWORD` | Grafana admin 비밀번호 |
| `.env` | `MONITORING_SERVER_URL`  | 모니터링 서버 URL      |

### 11.3 코드 적용 위치

| 파일                                                               | 역할                                           |
| ------------------------------------------------------------------ | ---------------------------------------------- |
| `infra/monitoring/docker-compose-monitoring.yml`                   | Prometheus, Grafana, Loki 컨테이너 정의        |
| `infra/monitoring/prometheus/prometheus.yml`                       | Backend `/api/actuator/prometheus` scrape 설정 |
| `infra/monitoring/grafana/provisioning/datasources/datasource.yml` | Grafana datasource 자동 등록                   |
| `infra/promtail/config.yml`                                        | Docker 컨테이너 로그 수집 설정                 |
| `Jenkinsfile-monitoring`                                           | 모니터링 서버 배포                             |

## 12. 외부 서비스 설정 체크리스트

- Google Cloud Console에서 OAuth Client ID와 Service Account를 발급했는가
- Kakao Developers에서 Android 플랫폼, 키 해시, 이메일 동의 항목을 설정했는가
- AWS S3 Bucket과 접근 권한이 준비되었는가
- GMS API Key가 발급되었는가
- SmartThings OAuth Client, Redirect URI, 권한 scope가 설정되었는가
- Docker Hub Access Token이 Jenkins Credential에 등록되었는가
- GitLab clone token과 Jenkins GitLab 연동이 설정되었는가
- 운영 도메인의 DNS가 Backend 서버를 바라보는가
- Grafana admin password와 모니터링 서버 IP가 설정되었는가
- `.env`, `frontend/.env`, Jenkins `env-file`에 실제 운영 값이 들어갔는가

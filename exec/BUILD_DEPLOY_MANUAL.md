# Bbaekkom 빌드 및 배포 매뉴얼

본 문서는 GitLab 저장소를 클론한 뒤 로컬 실행, 빌드, 배포까지 재현하기 위한 매뉴얼이다. 실제 운영 비밀 값은 저장소에 포함하지 않고, `.env.example` 및 본 문서의 변수 목록을 기준으로 별도 주입한다.

## 1. 프로젝트 개요

### 1.1 저장소

- GitLab 저장소: `https://lab.ssafy.com/s14-final/S14P31B108.git`
- 루트 디렉터리: `S14P31B108`
- 주요 모듈
  - `frontend`: React Native 모바일 앱
  - `backend`: Spring Boot API 서버
  - `ai`: FastAPI 기반 AI 서버
  - `infra`: Docker Compose, Nginx, Prometheus, Grafana, 배포 스크립트
  - `exec`: 산출물 및 포팅 문서

### 1.2 시스템 구성

![시스템 아키텍처](../asset/image/bbaekkom_system_architecture.png)

| 구분          | 구성                                                          |
| ------------- | ------------------------------------------------------------- |
| 모바일 앱     | React Native Android 앱                                       |
| Backend API   | Spring Boot, Spring Security, JPA, Redis, MySQL               |
| AI API        | FastAPI, Uvicorn, PostgreSQL(pgvector), Redis, CUDA 기반 추론 |
| Reverse Proxy | Nginx                                                         |
| DB            | MySQL 8.0, PostgreSQL 15(pgvector)                            |
| Cache         | Redis Alpine                                                  |
| Monitoring    | Prometheus, Grafana, Loki, Promtail                           |
| CI/CD         | Jenkins, Docker Hub, GitLab Webhook                           |

## 2. 개발 및 실행 환경

### 2.1 공통 도구

| 항목               | 버전/설정                                                |
| ------------------ | -------------------------------------------------------- |
| OS                 | Linux 서버 기준, 로컬은 Windows/WSL 또는 Linux 사용 가능 |
| Git                | GitLab clone 가능 버전                                   |
| Docker             | Docker Engine 및 Docker Compose v2                       |
| Timezone           | `Asia/Seoul`                                             |
| Container Registry | Docker Hub                                               |

### 2.2 Backend

| 항목            | 버전/설정                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Language        | Java 21                                                                                         |
| Framework       | Spring Boot `3.5.13`                                                                            |
| Build Tool      | Gradle Wrapper                                                                                  |
| 주요 라이브러리 | Spring Data JPA, Redis, Security, WebFlux, WebSocket, Validation, Actuator, Flyway, AWS S3, JWT |
| WAS             | 내장 Tomcat(Spring Boot executable jar)                                                         |
| Runtime Image   | `eclipse-temurin:21-jre-alpine`                                                                 |
| Build Image     | `eclipse-temurin:21-jdk-alpine`                                                                 |
| 기본 포트       | `8080`                                                                                          |
| Health Check    | `/api/actuator/health`                                                                          |
| Metrics         | `/api/actuator/prometheus`                                                                      |

### 2.3 AI Server

| 항목            | 버전/설정                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------- |
| Language        | Python `3.10`                                                                                      |
| Framework       | FastAPI `0.136.1`, Uvicorn `0.46.0`                                                                |
| Base Image      | `nvidia/cuda:12.2.2-cudnn8-runtime-ubuntu22.04`                                                    |
| 주요 라이브러리 | PyTorch(CUDA 12.1 wheel), OpenAI, Google GenAI, LangChain, SQLAlchemy, asyncpg, Redis, Ultralytics |
| 기본 포트       | `8000`                                                                                             |
| GPU             | NVIDIA Container Toolkit 필요                                                                      |
| Health Check    | `GET /`                                                                                            |

### 2.4 Frontend

| 항목           | 버전/설정                                         |
| -------------- | ------------------------------------------------- |
| Framework      | React Native `0.85.2`                             |
| React          | `19.2.3`                                          |
| Node.js        | `>= 22.11.0`                                      |
| Android Gradle | Android Gradle Plugin, React Native Gradle Plugin |
| Android SDK    | compileSdk `36`, targetSdk `36`, minSdk `24`      |
| Build Tools    | `36.0.0`                                          |
| NDK            | `27.1.12297006`                                   |
| Kotlin         | `2.1.20`                                          |
| Metro Port     | `8081`                                            |

### 2.5 IDE

| 용도             | 권장 IDE                   |
| ---------------- | -------------------------- |
| Backend          | IntelliJ IDEA 2024.x 이상  |
| Frontend Android | Android Studio 2024.x 이상 |
| AI Server        | PyCharm 또는 VS Code       |

저장소에는 IDE 실행 버전이 고정되어 있지 않다. Java 21, Node.js 22.11 이상, Android SDK 36, Python 3.10이 맞으면 동일하게 빌드 가능하다.

## 3. 환경 변수

### 3.1 루트 `.env`

루트에 `.env` 파일을 생성한다.

```bash
cp .env.example .env
```

운영/배포 환경에서는 Jenkins Credential의 `env-file`로 동일한 키를 주입한다.

| 구분             | 변수                                                                                                                                                                                                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MySQL            | `MYSQL_USERNAME`, `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_HOST`, `MYSQL_PORT`                                                                                                                                                                                                               |
| AI PostgreSQL    | `AI_POSTGRES_HOST`, `AI_POSTGRES_PORT`, `AI_POSTGRES_USER`, `AI_POSTGRES_PASSWORD`, `AI_POSTGRES_DB`                                                                                                                                                                                                |
| Redis            | `REDIS_HOST`, `REDIS_PORT`                                                                                                                                                                                                                                                                          |
| AWS S3           | `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_NAME`, `S3_REGION`                                                                                                                                                                                                                                     |
| GMS/OpenAI Proxy | `GMS_KEY`                                                                                                                                                                                                                                                                                           |
| Google Cloud TTS | `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_REGION`, `GOOGLE_SERVICE_ACCOUNT_BASE64`, `CLOUD_TTS_MODEL`, `CLOUD_TTS_LANGUAGE_CODE`, `CLOUD_TTS_DEFAULT_VOICE_NAME`, `CLOUD_TTS_AUDIO_ENCODING`, `CLOUD_TTS_AUDIO_CONTENT_TYPE`, `CLOUD_TTS_SAMPLE_RATE_HERTZ`                                             |
| AI 동시성        | `QWEN_MODEL_POOL_SIZE`, `QWEN_MAX_CONCURRENCY`, `LLM_MAX_CONCURRENCY`, `TTS_MAX_CONCURRENCY`, `CHARACTER_PERSONA_MAX_CONCURRENCY`, `CHARACTER_IMAGE_MAX_CONCURRENCY`, `EXTERNAL_API_THREAD_POOL_SIZE`, `TTS_THREAD_POOL_SIZE`, `LOCAL_INFERENCE_THREAD_POOL_SIZE`, `CPU_IO_THREAD_POOL_SIZE`        |
| Vision Detector  | `VISION_DETECTOR_DEVICE`, `VISION_DETECTOR_IMAGE_SIZE`, `VISION_DETECTOR_MAX_IMAGE_BYTES`, `VISION_DETECTOR_MAX_CANDIDATES`, `VISION_DETECTOR_INCLUDE_MASK_IMAGE`                                                                                                                                   |
| SQIDS            | `SQIDS_MIN_LENGTH`, `SQIDS_ALPHABET`                                                                                                                                                                                                                                                                |
| JWT              | `JWT_SECRET`, `JWT_ACCESS_EXPIRY`, `JWT_REFRESH_EXPIRY`                                                                                                                                                                                                                                             |
| Backend-AI 연동  | `AI_CLIENT_BASE_URL`, `AI_CLIENT_CONNECT_TIMEOUT_MS`, `AI_CLIENT_RESPONSE_TIMEOUT_MS`                                                                                                                                                                                                               |
| OAuth            | `GOOGLE_CLIENT_ID`                                                                                                                                                                                                                                                                                  |
| Docker Hub       | `DOCKER_HUB_USERNAME`                                                                                                                                                                                                                                                                               |
| Monitoring       | `GRAFANA_ADMIN_PASSWORD`, `MONITORING_SERVER_URL`                                                                                                                                                                                                                                                   |
| SSL              | `CERTBOT_EMAIL`                                                                                                                                                                                                                                                                                     |
| SmartThings      | `SMARTTHINGS_API_BASE_URL`, `SMARTTHINGS_AUTH_BASE_URL`, `SMARTTHINGS_TOKEN_URL`, `SMARTTHINGS_CLIENT_ID`, `SMARTTHINGS_CLIENT_SECRET`, `SMARTTHINGS_REDIRECT_URI`, `SMARTTHINGS_APP_REDIRECT_URI`, `SMARTTHINGS_TOKEN_SECRET`, `SMARTTHINGS_CONNECT_TIMEOUT_MS`, `SMARTTHINGS_RESPONSE_TIMEOUT_MS` |

### 3.2 Frontend `.env`

`frontend/.env` 파일을 생성한다.

```bash
cp frontend/.env.example frontend/.env
```

| 변수                   | 설명                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------- |
| `API_BASE_URL`         | 모바일 앱에서 호출할 Backend API URL. Android Emulator 로컬 실행 시 `http://10.0.2.2:8080/api/v1` |
| `GOOGLE_WEB_CLIENT_ID` | Google OAuth Web Client ID                                                                        |
| `KAKAO_NATIVE_APP_KEY` | Kakao Native App Key. Android Gradle 빌드 시 필수                                                 |

## 4. DB 및 프로퍼티 파일

### 4.1 Backend DB

| 항목                    | 값                                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------- |
| DBMS                    | MySQL 8.0                                                                                                            |
| 로컬 포트               | `3307:3306`                                                                                                          |
| JDBC URL                | `jdbc:mysql://${MYSQL_HOST}:${MYSQL_PORT}/${MYSQL_DATABASE}?serverTimezone=Asia/Seoul&createDatabaseIfNotExist=true` |
| 마이그레이션            | Flyway                                                                                                               |
| 운영 마이그레이션 경로  | `backend/src/main/resources/db/migration`                                                                            |
| 로컬 테스트 데이터 경로 | `backend/src/main/resources/db/testdata`                                                                             |

주요 Entity:

- User, Profile
- Character, Face, FaceStyle, HiddenPrompt, Personality
- ChatSession, ChatMessage
- Report, Emotion, ReportEmotion, ReportGuide, ReportKeyword, ReportDevelopmentLevel
- SmartThingsConnection, SmartThingsDevice, SmartThingsSetting, SmartThingsCommandLog

주요 설정 파일:

- `backend/src/main/resources/application.yml`
- `backend/src/main/resources/application-local.yml`
- `backend/src/main/resources/application-prod.yml`

로컬 프로필은 Flyway migration과 testdata를 모두 적용하며 `ddl-auto=update`를 사용한다. 운영 프로필은 migration만 적용하며 `ddl-auto=validate`를 사용한다.

### 4.2 AI DB

| 항목      | 값                                                                                                   |
| --------- | ---------------------------------------------------------------------------------------------------- |
| DBMS      | PostgreSQL 15 + pgvector                                                                             |
| 로컬 포트 | `5432:5432`                                                                                          |
| 환경 변수 | `AI_POSTGRES_HOST`, `AI_POSTGRES_PORT`, `AI_POSTGRES_USER`, `AI_POSTGRES_PASSWORD`, `AI_POSTGRES_DB` |
| 접속 방식 | SQLAlchemy + asyncpg                                                                                 |

AI 서버 설정 파일:

- `ai/app/core/config.py`

### 4.3 Redis

| 구분          | 컨테이너                  | 로컬 포트   | 용도                   |
| ------------- | ------------------------- | ----------- | ---------------------- |
| Backend Redis | `bbaekkom-redis-local`    | `6379:6379` | Backend 캐시/상태 저장 |
| AI Redis      | `bbaekkom-ai-redis-local` | `6380:6379` | AI 작업 큐/캐시        |

## 5. 로컬 실행

### 5.1 전체 Docker 실행

루트 디렉터리에서 실행한다.

```bash
docker compose --env-file .env -f infra/docker-compose-local.yml up -d --build
```

실행되는 서비스:

- `bbaekkom-mysql-local`
- `bbaekkom-backend-local`
- `bbaekkom-redis-local`
- `bbaekkom-ai-postgres-local`
- `bbaekkom-ai-redis-local`
- `bbaekkom-ai-local`

### 5.2 개별 서비스 실행

```bash
docker compose --env-file .env -f infra/docker-compose-local.yml up -d --build bbaekkom-backend
docker compose --env-file .env -f infra/docker-compose-local.yml up -d --build bbaekkom-ai
docker compose --env-file .env -f infra/docker-compose-local.yml up -d bbaekkom-mysql
```

### 5.3 로그 확인

```bash
docker logs -f bbaekkom-backend-local
docker logs -f bbaekkom-ai-local
docker logs -f bbaekkom-mysql-local
docker logs -f bbaekkom-redis-local
```

### 5.4 종료

```bash
docker compose -f infra/docker-compose-local.yml down
```

볼륨까지 삭제하려면 다음 명령을 사용한다.

```bash
docker compose -f infra/docker-compose-local.yml down -v
```

## 6. 빌드 방법

### 6.1 Backend Jar 빌드

```bash
cd backend
chmod +x ./gradlew
./gradlew build -x test
```

Docker 이미지 빌드:

```bash
cd backend
docker build --progress=plain -t ${DOCKER_HUB_USERNAME}/bbaekkom-backend:latest .
```

### 6.2 AI Docker 이미지 빌드

```bash
cd ai
docker build --progress=plain -t ${DOCKER_HUB_USERNAME}/bbaekkom-ai:latest .
```

AI 이미지는 CUDA 런타임 기반이므로 GPU 서버에는 NVIDIA Driver와 NVIDIA Container Toolkit이 필요하다.

### 6.3 Frontend Android 실행/빌드

```bash
cd frontend
npm install
npm run start
```

다른 터미널에서 Android 앱 실행:

```bash
cd frontend
npm run android
```

Android APK 빌드:

```bash
cd frontend/android
./gradlew assembleDebug
```

`KAKAO_NATIVE_APP_KEY`가 없으면 Gradle 빌드가 실패한다.

## 7. 배포 방법

### 7.1 Backend 운영 배포

관련 파일:

- `Jenkinsfile-backend`
- `infra/docker-compose-backend.yml`
- `infra/deploy-backend.sh`
- `infra/nginx/default.conf`
- `infra/nginx/upstream.conf`
- `infra/promtail/config.yml`

Jenkins 배포 흐름:

1. GitLab 저장소 checkout
2. Docker Hub 로그인
3. `backend` 디렉터리에서 Docker 이미지 빌드
4. `${DOCKER_HUB_USERNAME}/bbaekkom-backend:latest` push
5. 운영 서버 `/home/ubuntu/bbaekkom` 경로로 `.env`, compose, nginx, promtail, deploy script 복사
6. `infra/deploy-backend.sh` 실행
7. `https://<BACKEND_SERVER_IP>/health`, `https://<BACKEND_SERVER_IP>/api/actuator/health` 상태 확인

Backend는 blue/green 컨테이너를 사용한다.

- `bbaekkom-backend-blue-prod`
- `bbaekkom-backend-green-prod`

`deploy-backend.sh`는 현재 실행 중인 색상을 확인한 뒤 반대편 컨테이너를 새 이미지로 기동하고, Docker HEALTHCHECK가 `healthy`가 되면 Nginx upstream을 새 컨테이너로 전환한다.

운영 Compose 실행 예시:

```bash
cd /home/ubuntu/bbaekkom
export DOCKER_HUB_USERNAME=<dockerhub-username>
docker compose -f infra/docker-compose-backend.yml --env-file .env up -d
```

### 7.2 AI 운영 배포

관련 파일:

- `Jenkinsfile-ai`
- `infra/docker-compose-ai.yml`
- `ai/Dockerfile`

Jenkins 배포 흐름:

1. GitLab 저장소 checkout
2. Docker Hub 로그인
3. `ai` 디렉터리에서 Docker 이미지 빌드
4. `${DOCKER_HUB_USERNAME}/bbaekkom-ai:latest` push
5. AI 서버 `/home/bbaekkom/bbaekkom` 경로로 `.env`, compose 파일 복사
6. 운영 서버에서 이미지 pull
7. `docker compose -f infra/docker-compose-ai.yml --env-file .env up -d --force-recreate`
8. `http://localhost:8000/` 상태 확인

운영 Compose 실행 예시:

```bash
cd /home/bbaekkom/bbaekkom
export DOCKER_HUB_USERNAME=<dockerhub-username>
docker pull ${DOCKER_HUB_USERNAME}/bbaekkom-ai:latest
docker compose -f infra/docker-compose-ai.yml --env-file .env up -d --force-recreate
```

### 7.3 Monitoring 배포

관련 파일:

- `Jenkinsfile-monitoring`
- `infra/monitoring/docker-compose-monitoring.yml`
- `infra/monitoring/prometheus/prometheus.yml`
- `infra/monitoring/grafana/provisioning/datasources/datasource.yml`
- `infra/monitoring/loki/local-config.yaml`
- `infra/deploy-monitoring.sh`

구성 서비스:

- Prometheus `v2.50.1`
- Grafana `10.3.3`
- Loki `2.9.3`

Prometheus는 Backend의 `/api/actuator/prometheus`를 HTTPS로 scrape한다. Jenkins 배포 시 `prometheus.yml`의 `BACKEND_SERVER_IP` 플레이스홀더를 실제 Backend 서버 IP로 치환한다.

## 8. CI/CD 설정

### 8.1 Jenkins Credential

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

### 8.2 Jenkinsfile 역할

| 파일                     | 역할                                                            |
| ------------------------ | --------------------------------------------------------------- |
| `Jenkinsfile-backend-ci` | GitLab MR 대상 브랜치가 `develop`일 때 Backend Gradle 빌드 검증 |
| `Jenkinsfile-backend`    | Backend Docker 이미지 빌드, push, 운영 배포, health check       |
| `Jenkinsfile-ai`         | AI Docker 이미지 빌드, push, 운영 배포, health check            |
| `Jenkinsfile-monitoring` | Monitoring 설정 배포                                            |

## 9. 운영 포트

| 서비스        | 포트        |
| ------------- | ----------- |
| Nginx HTTP    | `80`        |
| Nginx HTTPS   | `443`       |
| Backend 내부  | `8080`      |
| AI API        | `8000`      |
| Backend Redis | `6379`      |
| AI PostgreSQL | `5432`      |
| Prometheus    | 내부 `9090` |
| Grafana       | `3000`      |
| Loki          | `3100`      |

## 10. 배포 시 특이사항

- Backend 운영 프로필은 `SPRING_PROFILES_ACTIVE=prod`를 사용한다.
- 로컬 Backend는 `SPRING_PROFILES_ACTIVE=local`을 사용한다.
- Backend Dockerfile은 `JAVA_OPTS`를 외부 환경 변수로 받아 JVM heap을 조정한다. 운영 Compose 기본값은 `-Xms512m -Xmx512m`이다.
- Backend는 graceful shutdown을 사용하며 Docker HEALTHCHECK는 `/api/actuator/health`를 확인한다.
- Backend 배포는 blue/green 방식으로 Nginx upstream을 교체한다. 새 컨테이너가 `healthy`가 되지 않으면 기존 upstream으로 유지한다.
- Nginx는 `/api/`, `/ws/`, SSE 구독 API를 Backend로 프록시한다.
- SSL 인증서는 Let's Encrypt Certbot 컨테이너로 갱신한다.
- AI 서버는 CUDA 12.2.2 런타임 기반이다. GPU 서버에서는 `docker compose` 실행 시 NVIDIA device reservation이 동작해야 한다.
- AI 서버는 Hugging Face, Torch, Ultralytics 캐시 볼륨을 사용한다.
- Frontend Dockerfile은 Metro 서버용 placeholder 수준이며, 실제 앱 실행/빌드는 React Native CLI와 Android Gradle을 사용한다.

## 11. 검증 명령

Backend:

```bash
curl http://localhost:8080/api/actuator/health
curl http://localhost:8080/api/actuator/prometheus
```

AI:

```bash
curl http://localhost:8000/
curl http://localhost:8000/db-test
```

운영 Backend:

```bash
curl https://<BACKEND_SERVER_IP>/health
curl https://<BACKEND_SERVER_IP>/api/actuator/health
```

컨테이너 상태:

```bash
docker ps
docker compose -f infra/docker-compose-backend.yml ps
docker compose -f infra/docker-compose-ai.yml ps
```

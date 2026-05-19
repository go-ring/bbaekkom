## 전체 제어 명령어

> 아래 명령어는 **프로젝트 루트**에서 실행해야 합니다.

### 컨테이너 전체 빌드 및 백그라운드 실행

```bash
docker-compose --env-file .env -f infra/docker-compose-local.yml up -d --build
```

### 전체 서버 내리기 (데이터 삭제 X)

```bash
docker-compose -f infra/docker-compose-local.yml down
```

### 전체 서버 내리기 (데이터까지 모두 삭제)

```bash
docker-compose -f infra/docker-compose-local.yml down -v
```

---

## 개별 서비스 실행 (Up)

### 백엔드

```bash
docker-compose -f infra/docker-compose-local.yml up -d --build bbaekkom-backend
```

### 프론트엔드

```bash
docker-compose -f infra/docker-compose-local.yml up -d --build bbaekkom-frontend
```

### AI 서버

```bash
docker-compose --env-file .env -f infra/docker-compose-local.yml up -d --build bbaekkom-ai
```

### MySQL

```bash
docker-compose -f infra/docker-compose-local.yml up -d bbaekkom-mysql
```

---

## 개별 서비스 중지

### 백엔드

```bash
docker-compose -f infra/docker-compose-local.yml stop bbaekkom-backend
```

### 프론트엔드

```bash
docker-compose -f infra/docker-compose-local.yml stop bbaekkom-frontend
```

### AI 서버

```bash
docker-compose -f infra/docker-compose-local.yml stop bbaekkom-ai
```

### MySQL

```bash
docker-compose -f infra/docker-compose-local.yml stop bbaekkom-mysql
```

---

## 📋 개별 서비스 로그 확인 (Logs)

### 백엔드

```bash
docker logs -f bbaekkom-backend-local
```

### 프론트엔드

```bash
docker logs -f bbaekkom-frontend-local
```

### AI 서버

```bash
docker logs -f bbaekkom-ai-local
```

아래의 CUDA 사용 내용이 출력되는지 확인해주세요.

```
CUDA Version 12.2.2
```

### MySQL

```bash
docker logs -f bbaekkom-mysql-local
```

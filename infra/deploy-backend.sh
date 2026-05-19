#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-infra/docker-compose-backend.yml}"
UPSTREAM_FILE="${UPSTREAM_FILE:-infra/nginx/upstream.conf}"
NGINX_CONTAINER="${NGINX_CONTAINER:-bbaekkom-nginx-prod}"
# 새 슬롯이 healthy가 될 때까지 기다리는 최대 시간(초), 초과 시 기존 슬롯 유지
HEALTH_TIMEOUT_SECONDS="${HEALTH_TIMEOUT_SECONDS:-180}"

if [ -z "${DOCKER_HUB_USERNAME:-}" ]; then
  echo "DOCKER_HUB_USERNAME이 필요합니다." >&2
  exit 1
fi

mkdir -p "$(dirname "$UPSTREAM_FILE")"

# upstream 파일이 없을 때 nginx가 시작할 수 있도록 기본 슬롯을 생성 ex) 최초 배포
if [ ! -f "$UPSTREAM_FILE" ]; then
  cat > "$UPSTREAM_FILE" <<'EOF'
upstream bbaekkom_backend {
    server bbaekkom-backend-blue:8080;
    keepalive 32;
}
EOF
fi

# Redis 우선 보장
docker compose -f "$COMPOSE_FILE" up -d bbaekkom-redis
docker pull "${DOCKER_HUB_USERNAME}/bbaekkom-backend:latest"

# 현재 실행 중인 슬롯 확인 함수
is_running() {
  docker inspect -f '{{.State.Running}}' "bbaekkom-backend-$1-prod" 2>/dev/null | grep -q true
}

# 현재 실행 중인 슬롯 확인
ACTIVE=""
if is_running blue; then
  ACTIVE="blue"
elif is_running green; then
  ACTIVE="green"
fi

# Blue, Green 중 실행 중인 슬롯을 기반으로 Target 설정
if [ "$ACTIVE" = "blue" ]; then
  TARGET="green"
elif [ "$ACTIVE" = "green" ]; then
  TARGET="blue"
else
  TARGET="blue"
fi

echo "실행중인 슬롯: ${ACTIVE:-none}"
echo "배포 타겟 슬롯: $TARGET"

# 기존 active 슬롯은 그대로 둔 채 target 슬롯만 새 이미지로 재생성
docker compose -f "$COMPOSE_FILE" up -d --no-deps --force-recreate "bbaekkom-backend-$TARGET"

CONTAINER="bbaekkom-backend-$TARGET-prod"
DEADLINE=$(( $(date +%s) + HEALTH_TIMEOUT_SECONDS ))
# Dockerfile HEALTHCHECK가 healthy가 될 때까지 대기. 실패 시 트래픽은 기존 슬롯에 유지
while [ "$(date +%s)" -lt "$DEADLINE" ]; do
  STATUS="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}starting{{end}}' "$CONTAINER" 2>/dev/null || echo starting)"
  echo "[$CONTAINER] 헬스 상태: $STATUS"
  if [ "$STATUS" = "healthy" ]; then
    break
  fi
  if [ "$STATUS" = "unhealthy" ]; then
    echo "새 백엔드 컨테이너가 unhealthy 상태입니다. 배포를 중단합니다." >&2
    docker logs --tail=120 "$CONTAINER" >&2 || true
    docker compose -f "$COMPOSE_FILE" stop "bbaekkom-backend-$TARGET" || true
    exit 1
  fi
  sleep 5
done

STATUS="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}starting{{end}}' "$CONTAINER" 2>/dev/null || echo starting)"
if [ "$STATUS" != "healthy" ]; then
  echo "[$CONTAINER] 헬스체크 시간이 초과되었습니다. 배포를 중단합니다." >&2
  docker logs --tail=120 "$CONTAINER" >&2 || true
  docker compose -f "$COMPOSE_FILE" stop "bbaekkom-backend-$TARGET" || true
  exit 1
fi

PREVIOUS_UPSTREAM="$(mktemp)"
cp "$UPSTREAM_FILE" "$PREVIOUS_UPSTREAM"

# nginx upstream 파일을 target 슬롯으로 전환
cat > "$UPSTREAM_FILE" <<EOF
upstream bbaekkom_backend {
    server bbaekkom-backend-$TARGET:8080;
    keepalive 32;
}
EOF

docker compose -f "$COMPOSE_FILE" up -d bbaekkom-nginx

# nginx 설정 검증 실패 시 upstream 파일을 이전 상태로 되돌리고 새 슬롯을 중지
if ! docker exec "$NGINX_CONTAINER" nginx -t; then
  echo "Nginx 설정 검증에 실패했습니다. 이전 Upstream 설정으로 롤백합니다." >&2
  cp "$PREVIOUS_UPSTREAM" "$UPSTREAM_FILE"
  docker exec "$NGINX_CONTAINER" nginx -s reload || true
  docker compose -f "$COMPOSE_FILE" stop "bbaekkom-backend-$TARGET" || true
  exit 1
fi

# nginx reload는 트래픽 전환 중단을 최소화하기 위해 master 프로세스를 유지한 채 설정만 다시 읽음
docker exec "$NGINX_CONTAINER" nginx -s reload

# 트래픽 전환 후 이전 슬롯만 중지. Spring/Docker graceful shutdown 설정이 진행 중인 요청을 보호
if [ -n "$ACTIVE" ] && [ "$ACTIVE" != "$TARGET" ]; then
  docker compose -f "$COMPOSE_FILE" stop "bbaekkom-backend-$ACTIVE"
fi

docker image prune -f
echo "🎉 무중단 배포 프로세스가 완료되었습니다. 현재 활성 슬롯: $TARGET"

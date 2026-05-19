#!/usr/bin/env bash

# 에러 발생 시 스크립트 즉시 중단
set -euo pipefail

echo "=============================================="
echo "📊 모니터링 서버 배포 시작"
echo "=============================================="

# 현재 스크립트가 위치한 디렉토리(infra)를 기준으로 monitoring 폴더로 이동
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" &> /dev/null && pwd)"
cd "$SCRIPT_DIR/monitoring"

echo "✅ 최신 모니터링 컨테이너 이미지를 확인 및 다운로드합니다..."
docker compose -f docker-compose-monitoring.yml pull

echo "✅ 기존 모니터링 컨테이너를 내리고, 새로운 설정으로 다시 띄웁니다..."
docker compose -f docker-compose-monitoring.yml down
docker compose -f docker-compose-monitoring.yml up -d --remove-orphans

# 젠킨스에서 넘겨준 IP (값을 안 넘겨주면 'localhost'를 기본값으로 사용)
SERVER_IP="${1:-localhost}"

echo "=============================================="
echo "🚀 모니터링 서버 배포가 완료되었습니다!"
echo "   - Grafana 접속: http://${SERVER_IP}:3000"
echo "   - 초기 계정: admin"
echo "   - 초기 비밀번호: .env에 설정한 GRAFANA_ADMIN_PASSWORD"
echo "=============================================="

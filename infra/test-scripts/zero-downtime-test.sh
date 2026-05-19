#!/usr/bin/env bash

# 무중단 배포 테스트 스크립트
# 실행 방법: ./zero-downtime-test.sh [IP 주소]

# 실행할 때 뒤에 IP를 안 적으면 localhost를 기본값으로 사용합니다.
SERVER_IP="${1:-localhost}"
API_URL="https://${SERVER_IP}/api/actuator/health"

echo "=============================================="
echo "🎯 무중단 배포 모니터링을 시작합니다."
echo "🔗 타겟 주소: $API_URL"
echo "🛑 중지하려면 Ctrl + C 를 누르세요."
echo "=============================================="

while true; do
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$API_URL")
  
  if [ "$HTTP_CODE" != "200" ]; then
    # 에러가 나면 빨간색으로 눈에 띄게 출력
    echo -e "\033[31m$(date '+%H:%M:%S.%3N') - 🚨 에러 발생! 응답코드: $HTTP_CODE \033[0m"
  else
    # 정상일 땐 시간과 함께 출력
    echo "$(date '+%H:%M:%S.%3N') - ✅ 정상: $HTTP_CODE"
  fi
done

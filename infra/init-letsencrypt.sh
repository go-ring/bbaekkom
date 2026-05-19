#!/usr/bin/env bash

# SSL 인증서 최초 발급을 위한 자동화 스크립트

set -euo pipefail

# 상위 폴더의 .env 파일이 있으면 환경변수로 불러오기
if [ -f "../.env" ]; then
  set -a
  source ../.env
  set +a
fi

domains=(bbaekkom.cloud www.bbaekkom.cloud)
rsa_key_size=4096
data_path="./infra/certbot"
email="${CERTBOT_EMAIL}"
staging=0 # 1이면 테스트 발급, 0이면 실제 발급

if [ -d "$data_path" ]; then
  read -p "기존 인증서 데이터가 있습니다. 삭제하고 새로 발급받으시겠습니까? (y/N) " decision
  if [ "$decision" != "Y" ] && [ "$decision" != "y" ]; then
    exit
  fi
fi

echo "### 1. Nginx용 권장 TLS 보안 파라미터 다운로드 중..."
mkdir -p "$data_path/conf"
curl -s https://raw.githubusercontent.com/certbot/certbot/master/certbot-nginx/certbot_nginx/_internal/tls_configs/options-ssl-nginx.conf > "$data_path/conf/options-ssl-nginx.conf"
curl -s https://raw.githubusercontent.com/certbot/certbot/master/certbot/certbot/ssl-dhparams.pem > "$data_path/conf/ssl-dhparams.pem"

echo "### 2. 더미(가짜) 인증서 생성 중..."
domain_name="${domains[0]}"
path="/etc/letsencrypt/live/$domain_name"

mkdir -p "$data_path/conf/live/$domain_name"

docker compose -f infra/docker-compose-backend.yml run --rm --entrypoint /bin/sh certbot -c "\
  mkdir -p $path && \
  openssl req -x509 -nodes -newkey rsa:$rsa_key_size -days 1 \
    -keyout $path/privkey.pem \
    -out $path/fullchain.pem \
    -subj '/CN=localhost'"

echo "### 3. Nginx 컨테이너 시작 중..."
docker compose -f infra/docker-compose-backend.yml up --force-recreate -d bbaekkom-nginx

# Nginx가 켜질 때까지 잠시 대기
sleep 3

echo "### 4. 더미(가짜) 인증서 삭제 중..."
docker compose -f infra/docker-compose-backend.yml run --rm --entrypoint /bin/sh certbot -c "\
  rm -Rf /etc/letsencrypt/live/$domain_name && \
  rm -Rf /etc/letsencrypt/archive/$domain_name && \
  rm -Rf /etc/letsencrypt/renewal/$domain_name.conf"

echo "### 5. Let's Encrypt에 진짜 인증서 발급 요청 중..."
domain_args=""
for domain in "${domains[@]}"; do
  domain_args="$domain_args -d $domain"
done

# 이메일 옵션 설정
case "$email" in
  "") email_arg="--register-unsafely-without-email" ;;
  *) email_arg="--email $email" ;;
esac

# 테스트 옵션
if [ $staging != "0" ]; then staging_arg="--staging"; else staging_arg=""; fi

docker compose -f infra/docker-compose-backend.yml run --rm --entrypoint /bin/sh certbot -c "\
  certbot certonly --webroot -w /var/www/certbot \
    $staging_arg \
    $email_arg \
    $domain_args \
    --rsa-key-size $rsa_key_size \
    --agree-tos \
    --force-renewal"

echo "### 6. Nginx Reload하여 진짜 인증서 적용 중..."
docker compose -f infra/docker-compose-backend.yml exec bbaekkom-nginx nginx -s reload
echo "🎉 SSL 인증서 발급이 완료되었습니다!"

# Build
FROM eclipse-temurin:21-jdk-alpine AS builder
WORKDIR /app

# 빌드 효율을 위한 캐싱
COPY gradlew .
COPY gradle gradle
COPY build.gradle .
COPY settings.gradle .

# 라이브러리 먼저 다운로드 (빌드 속도 향상)
RUN chmod +x gradlew && ./gradlew dependencies --no-daemon

# 소스 코드 복사 및 빌드
COPY src src
RUN ./gradlew bootJar --no-daemon

# Runtime
FROM eclipse-temurin:21-jre-alpine
RUN apk add --no-cache wget
WORKDIR /app

# 보안을 위한 전용 일반 계정 생성 및 전환
RUN addgroup -S spring && adduser -S spring -G spring
USER spring:spring

# 빌드 스테이지에서 생성된 결과물만 복사
COPY --from=builder /app/build/libs/*.jar app.jar

# JVM 옵스는 환경 변수 JAVA_OPTS로 외부 주입 (컨테이너 생성 시 -e JAVA_OPTS="-Xmx1024m" 등으로 전달)
# -XX:+UseG1GC: 최신 가비지 컬렉터
HEALTHCHECK --interval=10s --timeout=3s --start-period=40s --retries=12 \
  CMD wget -q -O /dev/null http://localhost:8080/api/actuator/health || exit 1

ENTRYPOINT ["sh", "-c", "java ${JAVA_OPTS} -XX:+UseG1GC -jar app.jar"]

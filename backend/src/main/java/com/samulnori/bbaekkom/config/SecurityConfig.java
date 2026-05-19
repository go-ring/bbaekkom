package com.samulnori.bbaekkom.config;

import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.security.JwtAuthenticationFilter;
import com.samulnori.bbaekkom.common.util.ErrorUtils;
import jakarta.servlet.DispatcherType;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * RN 모바일 앱을 위한 Spring Security 전역 보안 설정 클래스.
 * JWT 기반 Stateless 인증을 사용하므로, 세션·CSRF·폼 로그인 등 브라우저 기반 인증 기능은 모두 비활성화합니다.
 */
@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ErrorUtils errorUtils;

    /**
     * Spring Security 필터 체인
     *
     * @param http Spring Security HTTP 보안 설정을 구성하는 빌더 객체
     * @return 구성된 SecurityFilterChain
     * @throws Exception HttpSecurity 설정 중 발생할 수 있는 예외
     */
    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                // CSRF 보안 비활성화 (JWT 기반 Stateless 인증 방식에서는 불필요)
                .csrf(AbstractHttpConfigurer::disable)
                // CORS 설정 적용 (하단 corsConfigurationSource 참조)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                // 폼 로그인 및 기본 HTTP Basic 인증 비활성화
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                // 세션을 사용하지 않는 Stateless 정책 적용 (JWT 기반)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // 인증 실패(미인증) → 401, 인가 실패(권한 부족) → 403 및 JSON 반환 핸들링
                // (GlobalExceptionHandler는 필터단의 예외를 잡지 못하므로 여기서 직접 처리)
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint((request, response, authException) ->
                                errorUtils.writeErrorResponse(response, ErrorCode.UNAUTHORIZED))
                        .accessDeniedHandler((request, response, accessDeniedException) ->
                                errorUtils.writeErrorResponse(response, ErrorCode.FORBIDDEN)))
                // 엔드포인트별 인가(Authorization) 정책
                // TODO: JWT 구현 완료 후 각 도메인 담당자가 해당 경로의 권한을 세분화해야 합니다.
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                        .requestMatchers("/api/v1/profiles/*/characters/**").authenticated()
                        .requestMatchers("/api/v1/profiles/*/chats/**").authenticated()
                        .requestMatchers("/api/v1/profiles/*/objects/**").authenticated()
                        // 소셜 로그인, 토큰 재발급은 인증 없이 접근 가능
                        .requestMatchers("/api/v1/auth/login").permitAll()
                        .requestMatchers("/api/v1/auth/token/refresh").permitAll()
                        .requestMatchers("/ws/v1/**").permitAll()
                        .requestMatchers("/api/v1/smartthings/callback").permitAll()
                        // 로그아웃은 유효한 Access Token 필요
                        .requestMatchers("/api/v1/auth/logout").authenticated()
                        // 회원(User) API
                        .requestMatchers("/api/v1/users/**").authenticated()
                        .requestMatchers("/api/v1/smartthings/**").authenticated()
                        // 보고서(Report) API
                        .requestMatchers("/api/v1/profiles/*/reports/**").authenticated()
                        .requestMatchers("/api/v1/reports/**").authenticated()
                        // 프로필(Profile) API
                        .requestMatchers("/api/v1/profiles/**").permitAll()
                        // 캐릭터(Character) API
                        .requestMatchers("/api/v1/characters/**").permitAll()
                        // Actuator Health Check 및 Prometheus 지표 수집 엔드포인트는 인증 없이 접근 허용
                        .requestMatchers("/api/actuator/health", "/api/actuator/prometheus").permitAll()
                        // 위에 명시되지 않은 나머지 요청은 인증 필요
                        .anyRequest().authenticated())
                // JWT 필터를 UsernamePasswordAuthenticationFilter 앞에 삽입
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    /**
     * CORS 정책을 설정합니다.
     * RN 모바일 앱은 브라우저가 아니므로 CORS를 타지 않아 모든 Origin 허용이 보안 위협이 아닙니다.
     * Swagger UI, 웹 어드민 등 브라우저 기반 클라이언트가 생길 경우 Origin을 제한해야 합니다.
     *
     * @return 모든 경로(/**)에 CORS 정책이 적용된 CorsConfigurationSource
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration configuration = new CorsConfiguration();

        // RN 모바일 앱은 CORS를 타지 않으므로 모든 Origin 허용이 보안 위협이 아님 (디버깅용 설정)
        configuration.setAllowedOriginPatterns(List.of("*"));
        // GET, POST, PUT, PATCH, DELETE, OPTIONS 모든 HTTP 메서드 허용
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        // 모든 요청 헤더 허용
        configuration.setAllowedHeaders(List.of("*"));
        // 자격증명 포함 요청 허용
        configuration.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        // 서버의 모든 경로에 위 CORS 정책 적용
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    /**
     * PIN 암호화를 위한 BCryptPasswordEncoder 빈 등록
     *
     * @return PasswordEncoder 구현체
     */
    @Bean
    public org.springframework.security.crypto.password.PasswordEncoder passwordEncoder() {
        return new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
    }
}

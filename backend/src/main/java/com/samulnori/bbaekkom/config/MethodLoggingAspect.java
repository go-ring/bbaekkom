package com.samulnori.bbaekkom.config;

import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Slf4j
@Aspect
@Component
@ConditionalOnProperty(name = "app.logging.method.enabled", havingValue = "true")
public class MethodLoggingAspect {

    @Value("${app.logging.method.log-start:false}")
    private boolean logStart;

    @Value("${app.logging.method.slow-threshold-ms:1000}")
    private long slowThresholdMs;

    @Around("""
        within(com.samulnori.bbaekkom.domain..*Controller) ||
        within(com.samulnori.bbaekkom.domain..*Service) ||
        within(com.samulnori.bbaekkom.domain..*Client)
        """)
    public Object logMethod(ProceedingJoinPoint joinPoint) throws Throwable {
        String methodName = joinPoint.getSignature().toShortString();
        long startedAt = System.currentTimeMillis();

        if (logStart && log.isDebugEnabled()) {
            log.debug("Method start - method: {}", methodName);
        }

        try {
            Object result = joinPoint.proceed();
            long elapsedMs = System.currentTimeMillis() - startedAt;

            if (logStart && log.isDebugEnabled()) {
                log.debug("Method end - method: {}, elapsedMs: {}", methodName, elapsedMs);
            } else if (elapsedMs >= slowThresholdMs) {
                log.warn("Slow method - method: {}, elapsedMs: {}", methodName, elapsedMs);
            }

            return result;
        } catch (Throwable e) {
            long elapsedMs = System.currentTimeMillis() - startedAt;
            if (logStart && log.isDebugEnabled()) {
                log.debug("Method failed - method: {}, elapsedMs: {}, exception: {}", methodName, elapsedMs,
                        e.getClass().getSimpleName());
            }
            throw e;
        }
    }
}

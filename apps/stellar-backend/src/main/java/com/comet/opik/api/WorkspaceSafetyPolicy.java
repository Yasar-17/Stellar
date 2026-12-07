package com.comet.opik.api;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import lombok.Builder;

import java.util.List;

@Builder(toBuilder = true)
@JsonIgnoreProperties(ignoreUnknown = true)
@JsonInclude(JsonInclude.Include.NON_NULL)
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record WorkspaceSafetyPolicy(
        boolean enabled,
        String action,
        boolean enforceOnProxy,
        boolean redactOnIngest,
        boolean piiEnabled,
        double piiThreshold,
        List<String> piiEntities,
        boolean secretsEnabled,
        double secretsThreshold,
        boolean promptInjectionEnabled,
        double promptInjectionThreshold,
        boolean topicEnabled,
        List<String> restrictedTopics,
        boolean jsonSchemaEnabled,
        List<String> requiredKeys,
        List<String> customRedactionPatterns,
        GuardrailSafetyMetrics metrics) {

    @Builder(toBuilder = true)
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record GuardrailSafetyMetrics(
            long totalChecked,
            long passedCount,
            long blockedCount,
            long redactedCount,
            long loggedCount) {
    }

    public static WorkspaceSafetyPolicy defaultPolicy() {
        return WorkspaceSafetyPolicy.builder()
                .enabled(true)
                .action("redact")
                .enforceOnProxy(true)
                .redactOnIngest(true)
                .piiEnabled(true)
                .piiThreshold(0.5)
                .piiEntities(List.of(
                        "EMAIL_ADDRESS",
                        "PHONE_NUMBER",
                        "US_SSN",
                        "CREDIT_CARD",
                        "IP_ADDRESS"))
                .secretsEnabled(true)
                .secretsThreshold(0.5)
                .promptInjectionEnabled(true)
                .promptInjectionThreshold(0.65)
                .topicEnabled(false)
                .restrictedTopics(List.of())
                .jsonSchemaEnabled(false)
                .requiredKeys(List.of())
                .customRedactionPatterns(List.of())
                .build();
    }
}


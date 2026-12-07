package com.comet.opik.api;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;

import java.util.List;

@Builder(toBuilder = true)
@JsonIgnoreProperties(ignoreUnknown = true)
@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
public record GuardrailSandboxRequest(
        @NotBlank String text,
        String action,
        Boolean piiEnabled,
        Double piiThreshold,
        List<String> piiEntities,
        Boolean secretsEnabled,
        Double secretsThreshold,
        Boolean promptInjectionEnabled,
        Double promptInjectionThreshold,
        Boolean topicEnabled,
        List<String> restrictedTopics,
        Boolean jsonSchemaEnabled,
        List<String> requiredKeys,
        List<String> customRedactionPatterns) {
}


package com.comet.opik.infrastructure.auth;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.annotation.JsonNaming;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Builder;

import java.time.Instant;
import java.util.List;

public final class LocalAuthModels {

    private LocalAuthModels() {
    }

    @Builder(toBuilder = true)
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record LocalUser(
            String id,
            String username,
            String email,
            @JsonIgnore String passwordHash,
            String role,
            String workspaceId,
            String workspaceName,
            boolean active,
            Instant createdAt) {
    }

    @Builder(toBuilder = true)
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record LocalApiKeyView(
            String id,
            String userId,
            String name,
            String keyPrefix,
            @JsonIgnore String keyHash,
            String role,
            String workspaceId,
            String workspaceName,
            boolean revoked,
            Instant createdAt,
            Instant lastUsedAt) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record LoginRequest(
            @NotBlank String identifier,
            @NotBlank String password) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record RegisterRequest(
            @NotBlank @Size(min = 2, max = 64) String username,
            @NotBlank @Size(min = 3, max = 160) String email,
            @NotBlank @Size(min = 4, max = 128) String password,
            String role) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record UpdateUserRoleRequest(
            @NotBlank String role,
            Boolean active) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record CreateApiKeyRequest(
            @NotBlank @Size(min = 2, max = 100) String name,
            String role) {
    }

    @Builder(toBuilder = true)
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record CreateApiKeyResponse(
            LocalApiKeyView apiKey,
            String rawKey) {
    }

    @Builder(toBuilder = true)
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    public record AuthSessionResponse(
            boolean authenticated,
            String authMode,
            boolean requireAuth,
            String userId,
            String username,
            String email,
            String role,
            String workspaceId,
            String workspaceName,
            List<String> permissions) {
    }
}

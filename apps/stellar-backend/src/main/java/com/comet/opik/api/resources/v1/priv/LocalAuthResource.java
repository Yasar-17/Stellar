package com.comet.opik.api.resources.v1.priv;

import com.codahale.metrics.annotation.Timed;
import com.comet.opik.domain.ProjectService;
import com.comet.opik.infrastructure.AuthenticationConfig;
import com.comet.opik.infrastructure.auth.AuthService;
import com.comet.opik.infrastructure.auth.LocalAuthModels.AuthSessionResponse;
import com.comet.opik.infrastructure.auth.LocalAuthModels.CreateApiKeyRequest;
import com.comet.opik.infrastructure.auth.LocalAuthModels.CreateApiKeyResponse;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalApiKeyView;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalUser;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LoginRequest;
import com.comet.opik.infrastructure.auth.LocalAuthModels.RegisterRequest;
import com.comet.opik.infrastructure.auth.LocalAuthModels.UpdateUserRoleRequest;
import com.comet.opik.infrastructure.auth.LocalAuthRepository;
import com.comet.opik.infrastructure.auth.LocalAuthService;
import com.comet.opik.infrastructure.auth.LocalAuthService.AuthenticatedIdentity;
import com.comet.opik.infrastructure.auth.LocalJwtUtil;
import com.comet.opik.infrastructure.auth.LocalRole;
import com.comet.opik.infrastructure.auth.RequestContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.inject.Inject;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.NewCookie;
import jakarta.ws.rs.core.Response;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;
import ru.vyarus.dropwizard.guice.module.yaml.bind.Config;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

@Slf4j
@Path("/v1/private/auth")
@Produces(MediaType.APPLICATION_JSON)
@Consumes(MediaType.APPLICATION_JSON)
@Timed
@RequiredArgsConstructor(onConstructor_ = @Inject)
@Tag(name = "Local Auth", description = "Self-hosted multi-user authentication, RBAC, and API keys")
public class LocalAuthResource {

    private final @NonNull AuthenticationConfig config;
    private final @NonNull LocalAuthRepository repository;
    private final @NonNull AuthService authService;

    @GET
    @Path("/me")
    @Operation(summary = "Get current authenticated session profile")
    public Response me(@Context HttpHeaders headers) {
        Optional<AuthenticatedIdentity> identityOpt = resolveCurrentIdentity(headers);
        if (identityOpt.isEmpty()) {
            return Response.ok(AuthSessionResponse.builder()
                    .authenticated(false)
                    .authMode(StringUtils.defaultIfBlank(config.getMode(), "local"))
                    .requireAuth(config.isRequireAuth())
                    .workspaceId(ProjectService.DEFAULT_WORKSPACE_ID)
                    .workspaceName(ProjectService.DEFAULT_WORKSPACE_NAME)
                    .permissions(List.of())
                    .build()).build();
        }
        AuthenticatedIdentity id = identityOpt.get();
        return Response.ok(toSessionResponse(id)).build();
    }

    @POST
    @Path("/login")
    @Operation(summary = "Sign in with username or email and password")
    public Response login(@NotNull @Valid LoginRequest request) {
        Optional<LocalUser> userOpt = repository.findByIdentifier(request.identifier().trim());
        if (userOpt.isEmpty() || !userOpt.get().active()
                || !LocalJwtUtil.verifyPassword(request.password(), userOpt.get().passwordHash())) {
            throw new ClientErrorException("Invalid username/email or password", Response.Status.UNAUTHORIZED);
        }
        LocalUser user = userOpt.get();
        return issueSessionResponse(user);
    }

    @POST
    @Path("/register")
    @Operation(summary = "Register a new local user account")
    public Response register(@NotNull @Valid RegisterRequest request) {
        if (repository.findByIdentifier(request.username().trim()).isPresent()
                || repository.findByIdentifier(request.email().trim()).isPresent()) {
            throw new ClientErrorException("A user with this username or email already exists", Response.Status.CONFLICT);
        }
        LocalRole role = LocalRole.fromString(request.role());
        // Self-registration defaults to DEVELOPER unless explicitly registering as ANNOTATOR or DEVELOPER
        if (role == LocalRole.ADMIN && repository.listUsers().stream().anyMatch(u -> "ADMIN".equals(u.role()))) {
            role = LocalRole.DEVELOPER;
        }
        LocalUser created = repository.createUser(request.username(), request.email(), request.password(), role);
        return issueSessionResponse(created);
    }

    @POST
    @Path("/logout")
    @Operation(summary = "Clear the active session cookie")
    public Response logout() {
        NewCookie clearedCookie = new NewCookie.Builder(RequestContext.SESSION_COOKIE)
                .value("")
                .path("/")
                .maxAge(0)
                .httpOnly(true)
                .sameSite(NewCookie.SameSite.LAX)
                .build();
        return Response.ok(AuthSessionResponse.builder()
                .authenticated(false)
                .authMode(StringUtils.defaultIfBlank(config.getMode(), "local"))
                .requireAuth(config.isRequireAuth())
                .workspaceId(ProjectService.DEFAULT_WORKSPACE_ID)
                .workspaceName(ProjectService.DEFAULT_WORKSPACE_NAME)
                .permissions(List.of())
                .build()).cookie(clearedCookie).build();
    }

    @GET
    @Path("/users")
    @Operation(summary = "List workspace collaborators and roles (Admin only)")
    public Response listUsers(@Context HttpHeaders headers) {
        AuthenticatedIdentity actor = requireIdentity(headers);
        if (actor.role() != LocalRole.ADMIN) {
            throw new ClientErrorException("ADMIN role is required to view collaborators", Response.Status.FORBIDDEN);
        }
        return Response.ok(repository.listUsers()).build();
    }

    @PUT
    @Path("/users/{userId}/role")
    @Operation(summary = "Update a collaborator's RBAC role or active status (Admin only)")
    public Response updateUserRole(
            @PathParam("userId") String userId,
            @NotNull @Valid UpdateUserRoleRequest request,
            @Context HttpHeaders headers) {
        AuthenticatedIdentity actor = requireIdentity(headers);
        if (actor.role() != LocalRole.ADMIN) {
            throw new ClientErrorException("ADMIN role is required to change collaborator roles", Response.Status.FORBIDDEN);
        }
        LocalUser existing = repository.findById(userId)
                .orElseThrow(() -> new ClientErrorException("User not found", Response.Status.NOT_FOUND));
        LocalRole nextRole = LocalRole.fromString(request.role());
        boolean active = request.active() != null ? request.active() : existing.active();
        LocalUser updated = repository.updateUserRole(userId, nextRole, active)
                .orElseThrow(() -> new ClientErrorException("User not found", Response.Status.NOT_FOUND));
        return Response.ok(updated).build();
    }

    @GET
    @Path("/api-keys")
    @Operation(summary = "List API keys for the current user (or all keys for Admin)")
    public Response listApiKeys(@Context HttpHeaders headers) {
        AuthenticatedIdentity actor = requireIdentity(headers);
        LocalUser user = repository.findById(actor.userId())
                .orElseThrow(() -> new ClientErrorException("User not found", Response.Status.NOT_FOUND));
        List<LocalApiKeyView> keys = repository.listApiKeys(user);
        return Response.ok(keys).build();
    }

    @POST
    @Path("/api-keys")
    @Operation(summary = "Create a new scoped API key")
    public Response createApiKey(@NotNull @Valid CreateApiKeyRequest request, @Context HttpHeaders headers) {
        AuthenticatedIdentity actor = requireIdentity(headers);
        if (actor.role() == LocalRole.ANNOTATOR) {
            throw new ClientErrorException("ANNOTATOR role cannot mint SDK API keys", Response.Status.FORBIDDEN);
        }
        LocalUser owner = repository.findById(actor.userId())
                .orElseThrow(() -> new ClientErrorException("User not found", Response.Status.NOT_FOUND));
        LocalRole keyRole = StringUtils.isNotBlank(request.role()) ? LocalRole.fromString(request.role()) : actor.role();
        CreateApiKeyResponse created = repository.createApiKey(owner, request.name(), keyRole);
        return Response.status(Response.Status.CREATED).entity(created).build();
    }

    @DELETE
    @Path("/api-keys/{keyId}")
    @Operation(summary = "Revoke an existing API key")
    public Response revokeApiKey(@PathParam("keyId") String keyId, @Context HttpHeaders headers) {
        AuthenticatedIdentity actor = requireIdentity(headers);
        LocalUser user = repository.findById(actor.userId())
                .orElseThrow(() -> new ClientErrorException("User not found", Response.Status.NOT_FOUND));
        if (!repository.revokeApiKey(keyId, user)) {
            throw new ClientErrorException("API key not found or not owned by user", Response.Status.NOT_FOUND);
        }
        return Response.noContent().build();
    }

    private Response issueSessionResponse(LocalUser user) {
        int ttlHours = Math.max(1, config.getSessionTtlHours());
        long exp = Instant.now().plus(ttlHours, ChronoUnit.HOURS).getEpochSecond();
        String jwt = LocalJwtUtil.createToken(new LocalJwtUtil.JwtClaims(
                user.id(),
                user.username(),
                user.email(),
                user.role(),
                user.workspaceId(),
                user.workspaceName(),
                exp), config.getJwtSecret());

        NewCookie cookie = new NewCookie.Builder(RequestContext.SESSION_COOKIE)
                .value(jwt)
                .path("/")
                .maxAge(ttlHours * 3600)
                .httpOnly(true)
                .sameSite(NewCookie.SameSite.LAX)
                .build();

        LocalRole role = LocalRole.fromString(user.role());
        AuthSessionResponse payload = AuthSessionResponse.builder()
                .authenticated(true)
                .authMode(StringUtils.defaultIfBlank(config.getMode(), "local"))
                .requireAuth(config.isRequireAuth())
                .userId(user.id())
                .username(user.username())
                .email(user.email())
                .role(role.name())
                .workspaceId(user.workspaceId())
                .workspaceName(user.workspaceName())
                .permissions(role.permissionValues().stream().sorted().toList())
                .build();

        return Response.ok(payload).cookie(cookie).build();
    }

    private AuthenticatedIdentity requireIdentity(HttpHeaders headers) {
        return resolveCurrentIdentity(headers)
                .orElseThrow(() -> new ClientErrorException("Authentication required", Response.Status.UNAUTHORIZED));
    }

    private Optional<AuthenticatedIdentity> resolveCurrentIdentity(HttpHeaders headers) {
        if (authService instanceof LocalAuthService localAuthService) {
            var sessionCookie = headers.getCookies().get(RequestContext.SESSION_COOKIE);
            return localAuthService.resolveIdentity(headers, sessionCookie);
        }
        return Optional.empty();
    }

    private AuthSessionResponse toSessionResponse(AuthenticatedIdentity id) {
        return AuthSessionResponse.builder()
                .authenticated(true)
                .authMode(StringUtils.defaultIfBlank(config.getMode(), "local"))
                .requireAuth(config.isRequireAuth())
                .userId(id.userId())
                .username(id.username())
                .email(id.email())
                .role(id.role().name())
                .workspaceId(id.workspaceId())
                .workspaceName(id.workspaceName())
                .permissions(id.role().permissionValues().stream().sorted().toList())
                .build();
    }
}

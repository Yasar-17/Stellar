package com.comet.opik.infrastructure.auth;

import com.comet.opik.domain.ProjectService;
import com.comet.opik.domain.mcpoauth.ValidatedToken;
import com.comet.opik.infrastructure.AuthenticationConfig;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalApiKeyView;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalUser;
import com.comet.opik.utils.WorkspaceUtils;
import jakarta.inject.Provider;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.core.Cookie;
import jakarta.ws.rs.core.HttpHeaders;
import jakarta.ws.rs.core.Response;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.commons.lang3.StringUtils;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

import static com.comet.opik.infrastructure.auth.RequestContext.WORKSPACE_HEADER;

@Slf4j
@RequiredArgsConstructor
public class LocalAuthService implements AuthService {

    private static final Pattern ANNOTATOR_ALLOWED_WRITE_PATHS = Pattern.compile(
            "^/?v1/private/(annotation-queues/.+|traces/.*/(feedback-scores|comments)|traces/feedback-scores|spans/.*/(feedback-scores|comments)|threads/.*/(feedback-scores|comments)|auth/(logout|api-keys)).*");

    private static final Pattern ADMIN_ONLY_WRITE_PATHS = Pattern.compile(
            "^/?v1/private/(guardrails/safety.*|model-prices.*|auth/users.*|workspaces/configurations.*)");

    private final @NonNull AuthenticationConfig config;
    private final @NonNull Provider<RequestContext> requestContext;
    private final @NonNull Provider<LocalAuthRepository> repositoryProvider;

    @Override
    public void authenticate(HttpHeaders headers, Cookie sessionToken, ContextInfoHolder contextInfo) {
        String workspaceName = WorkspaceUtils.getWorkspaceName(headers.getHeaderString(WORKSPACE_HEADER));
        String path = contextInfo != null && contextInfo.uriInfo() != null
                ? contextInfo.uriInfo().getPath()
                : "";
        String method = contextInfo != null ? StringUtils.defaultString(contextInfo.method(), "GET") : "GET";

        Optional<AuthenticatedIdentity> resolved = resolveIdentity(headers, sessionToken);
        if (resolved.isPresent()) {
            AuthenticatedIdentity id = resolved.get();
            if (!id.workspaceName().equals(workspaceName)
                    && !ProjectService.DEFAULT_WORKSPACE_NAME.equals(workspaceName)) {
                throw new ClientErrorException("Workspace not found", Response.Status.NOT_FOUND);
            }

            enforceRoleAccess(id.role(), method, path);

            RequestContext ctx = requestContext.get();
            ctx.setUserName(id.username());
            ctx.setWorkspaceId(id.workspaceId());
            ctx.setWorkspaceName(id.workspaceName());
            ctx.setApiKey(id.apiKeyLabel());
            ctx.setPermissions(id.role().permissionValues());
            return;
        }

        // Strict API key / token failure if caller explicitly sent a credential that didn't verify
        String rawCredential = extractCredentialHeader(headers);
        if (StringUtils.isNotBlank(rawCredential)) {
            throw new ClientErrorException("Invalid or revoked API key / bearer token", Response.Status.UNAUTHORIZED);
        }

        // Optional /v1/private/auth/me always allowed to inspect unauthenticated state cleanly
        if (path.endsWith("v1/private/auth/me")) {
            requestContext.get().setWorkspaceId(ProjectService.DEFAULT_WORKSPACE_ID);
            requestContext.get().setWorkspaceName(ProjectService.DEFAULT_WORKSPACE_NAME);
            return;
        }

        if (config.isRequireAuth()) {
            throw new ClientErrorException("Authentication required", Response.Status.UNAUTHORIZED);
        }

        if (!ProjectService.DEFAULT_WORKSPACE_NAME.equals(workspaceName)) {
            throw new ClientErrorException("Workspace not found", Response.Status.NOT_FOUND);
        }

        RequestContext ctx = requestContext.get();
        ctx.setUserName(ProjectService.DEFAULT_USER);
        ctx.setWorkspaceId(ProjectService.DEFAULT_WORKSPACE_ID);
        ctx.setWorkspaceName(ProjectService.DEFAULT_WORKSPACE_NAME);
        ctx.setApiKey("default");
        ctx.setPermissions(LocalRole.ADMIN.permissionValues());
    }

    @Override
    public void authenticateSession(Cookie sessionToken) {
        if (config.isRequireAuth() && resolveFromCookie(sessionToken).isEmpty()) {
            throw new ClientErrorException("Session expired or missing", Response.Status.UNAUTHORIZED);
        }
    }

    @Override
    public List<WorkspaceInfo> listEligibleWorkspaces(Cookie sessionToken) {
        return List.of(WorkspaceInfo.builder()
                .id(ProjectService.DEFAULT_WORKSPACE_ID)
                .name(ProjectService.DEFAULT_WORKSPACE_NAME)
                .isDefault(true)
                .build());
    }

    @Override
    public UserWorkspace authorizeWorkspace(Cookie sessionToken, @NonNull String workspaceName) {
        String userName = resolveFromCookie(sessionToken)
                .map(AuthenticatedIdentity::username)
                .orElse(ProjectService.DEFAULT_USER);
        return UserWorkspace.builder()
                .userName(userName)
                .workspaceId(ProjectService.DEFAULT_WORKSPACE_ID)
                .workspaceName(ProjectService.DEFAULT_WORKSPACE_NAME)
                .build();
    }

    @Override
    public void authorizeOAuth(@NonNull ValidatedToken token, @NonNull ContextInfoHolder contextInfo) {
        RequestContext ctx = requestContext.get();
        ctx.setUserName(token.userName());
        ctx.setWorkspaceId(token.workspaceId());
        ctx.setWorkspaceName(token.workspaceName());
        ctx.setPermissions(LocalRole.DEVELOPER.permissionValues());
    }

    public Optional<AuthenticatedIdentity> resolveIdentity(HttpHeaders headers, Cookie sessionToken) {
        Optional<AuthenticatedIdentity> fromHeader = resolveFromHeader(headers);
        if (fromHeader.isPresent()) {
            return fromHeader;
        }
        return resolveFromCookie(sessionToken);
    }

    public Optional<AuthenticatedIdentity> resolveFromCookie(Cookie sessionToken) {
        if (sessionToken == null || StringUtils.isBlank(sessionToken.getValue())) {
            return Optional.empty();
        }
        return verifyJwtIdentity(sessionToken.getValue());
    }

    private Optional<AuthenticatedIdentity> resolveFromHeader(HttpHeaders headers) {
        if (headers == null) {
            return Optional.empty();
        }
        String raw = extractCredentialHeader(headers);
        if (StringUtils.isBlank(raw)) {
            return Optional.empty();
        }

        // Reject well-known placeholder values like "default" cleanly when looking up real keys
        if ("default".equalsIgnoreCase(raw.trim())) {
            return Optional.empty();
        }

        if (raw.chars().filter(ch -> ch == '.').count() == 2) {
            Optional<AuthenticatedIdentity> jwtId = verifyJwtIdentity(raw);
            if (jwtId.isPresent()) {
                return jwtId;
            }
        }

        Optional<LocalApiKeyView> keyOpt = repositoryProvider.get().findActiveApiKey(raw);
        if (keyOpt.isPresent()) {
            LocalApiKeyView key = keyOpt.get();
            Optional<LocalUser> userOpt = repositoryProvider.get().findById(key.userId());
            if (userOpt.isPresent() && userOpt.get().active()) {
                LocalUser user = userOpt.get();
                return Optional.of(new AuthenticatedIdentity(
                        user.id(),
                        user.username(),
                        user.email(),
                        LocalRole.fromString(key.role()),
                        key.workspaceId(),
                        key.workspaceName(),
                        key.keyPrefix()));
            }
        }
        return Optional.empty();
    }

    private Optional<AuthenticatedIdentity> verifyJwtIdentity(String token) {
        Optional<LocalJwtUtil.JwtClaims> claimsOpt = LocalJwtUtil.verifyToken(token, config.getJwtSecret());
        if (claimsOpt.isEmpty()) {
            return Optional.empty();
        }
        LocalJwtUtil.JwtClaims claims = claimsOpt.get();
        Optional<LocalUser> userOpt = repositoryProvider.get().findById(claims.sub());
        if (userOpt.isPresent()) {
            LocalUser user = userOpt.get();
            if (!user.active()) {
                return Optional.empty();
            }
            return Optional.of(new AuthenticatedIdentity(
                    user.id(),
                    user.username(),
                    user.email(),
                    LocalRole.fromString(user.role()),
                    user.workspaceId(),
                    user.workspaceName(),
                    "session"));
        }
        return Optional.of(new AuthenticatedIdentity(
                claims.sub(),
                claims.username(),
                claims.email(),
                LocalRole.fromString(claims.role()),
                StringUtils.defaultIfBlank(claims.workspaceId(), ProjectService.DEFAULT_WORKSPACE_ID),
                StringUtils.defaultIfBlank(claims.workspaceName(), ProjectService.DEFAULT_WORKSPACE_NAME),
                "session"));
    }

    private static String extractCredentialHeader(HttpHeaders headers) {
        String auth = headers.getHeaderString(HttpHeaders.AUTHORIZATION);
        if (StringUtils.isNotBlank(auth)) {
            String trimmed = auth.trim();
            if (trimmed.toLowerCase(Locale.ROOT).startsWith("bearer ")) {
                return trimmed.substring(7).trim();
            }
            return trimmed;
        }
        String apiKey = headers.getHeaderString("X-API-Key");
        return StringUtils.trimToNull(apiKey);
    }

    private static void enforceRoleAccess(LocalRole role, String method, String path) {
        boolean isWrite = !"GET".equalsIgnoreCase(method)
                && !"HEAD".equalsIgnoreCase(method)
                && !"OPTIONS".equalsIgnoreCase(method);
        if (!isWrite) {
            return;
        }

        if (role == LocalRole.ANNOTATOR) {
            if ("DELETE".equalsIgnoreCase(method) || !ANNOTATOR_ALLOWED_WRITE_PATHS.matcher(path).matches()) {
                throw new ClientErrorException(
                        "Insufficient permissions: ANNOTATOR role is restricted to annotation queues and SME feedback",
                        Response.Status.FORBIDDEN);
            }
            return;
        }

        if (role == LocalRole.DEVELOPER && ADMIN_ONLY_WRITE_PATHS.matcher(path).matches()) {
            throw new ClientErrorException(
                    "Insufficient permissions: ADMIN role is required for workspace governance and policy configuration",
                    Response.Status.FORBIDDEN);
        }
    }

    public record AuthenticatedIdentity(
            String userId,
            String username,
            String email,
            LocalRole role,
            String workspaceId,
            String workspaceName,
            String apiKeyLabel) {
    }
}

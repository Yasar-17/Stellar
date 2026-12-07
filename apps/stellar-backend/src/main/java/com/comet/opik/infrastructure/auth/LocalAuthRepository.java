package com.comet.opik.infrastructure.auth;

import com.comet.opik.domain.ProjectService;
import com.comet.opik.infrastructure.auth.LocalAuthModels.CreateApiKeyResponse;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalApiKeyView;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalUser;
import jakarta.inject.Inject;
import jakarta.inject.Singleton;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import ru.vyarus.guicey.jdbi3.tx.TransactionTemplate;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

import static com.comet.opik.infrastructure.db.TransactionTemplateAsync.READ_ONLY;
import static com.comet.opik.infrastructure.db.TransactionTemplateAsync.WRITE;

@Slf4j
@Singleton
@RequiredArgsConstructor(onConstructor_ = @Inject)
public class LocalAuthRepository {

    private final @NonNull TransactionTemplate template;
    private final AtomicBoolean seeded = new AtomicBoolean(false);

    public void ensureSeedUsers() {
        if (seeded.get()) {
            return;
        }
        try {
            template.inTransaction(WRITE, handle -> {
                LocalAuthDAO dao = handle.attach(LocalAuthDAO.class);
                if (dao.countUsers() == 0) {
                    log.info("Seeding default Stellar local users (admin, developer, annotator)");
                    dao.insertUser(
                            UUID.randomUUID().toString(),
                            "admin",
                            "admin@stellar.local",
                            LocalJwtUtil.hashPassword("stellar-admin"),
                            LocalRole.ADMIN.name(),
                            ProjectService.DEFAULT_WORKSPACE_ID,
                            ProjectService.DEFAULT_WORKSPACE_NAME,
                            true);
                    dao.insertUser(
                            UUID.randomUUID().toString(),
                            "developer",
                            "dev@stellar.local",
                            LocalJwtUtil.hashPassword("stellar-dev"),
                            LocalRole.DEVELOPER.name(),
                            ProjectService.DEFAULT_WORKSPACE_ID,
                            ProjectService.DEFAULT_WORKSPACE_NAME,
                            true);
                    dao.insertUser(
                            UUID.randomUUID().toString(),
                            "annotator",
                            "annotator@stellar.local",
                            LocalJwtUtil.hashPassword("stellar-sme"),
                            LocalRole.ANNOTATOR.name(),
                            ProjectService.DEFAULT_WORKSPACE_ID,
                            ProjectService.DEFAULT_WORKSPACE_NAME,
                            true);
                }
                return null;
            });
            seeded.set(true);
        } catch (Exception ex) {
            log.warn("Deferred seeding local_users (tables may still be initializing): {}", ex.getMessage());
        }
    }

    public Optional<LocalUser> findByIdentifier(String identifier) {
        ensureSeedUsers();
        return template.inTransaction(READ_ONLY, handle -> handle.attach(LocalAuthDAO.class).findByIdentifier(identifier));
    }

    public Optional<LocalUser> findById(String id) {
        ensureSeedUsers();
        return template.inTransaction(READ_ONLY, handle -> handle.attach(LocalAuthDAO.class).findById(id));
    }

    public LocalUser createUser(String username, String email, String rawPassword, LocalRole role) {
        ensureSeedUsers();
        String id = UUID.randomUUID().toString();
        String hash = LocalJwtUtil.hashPassword(rawPassword);
        template.inTransaction(WRITE, handle -> {
            handle.attach(LocalAuthDAO.class).insertUser(
                    id,
                    username.trim(),
                    email.trim().toLowerCase(),
                    hash,
                    role.name(),
                    ProjectService.DEFAULT_WORKSPACE_ID,
                    ProjectService.DEFAULT_WORKSPACE_NAME,
                    true);
            return null;
        });
        return findById(id).orElseThrow();
    }

    public List<LocalUser> listUsers() {
        ensureSeedUsers();
        return template.inTransaction(READ_ONLY, handle -> handle.attach(LocalAuthDAO.class).listUsers());
    }

    public Optional<LocalUser> updateUserRole(String userId, LocalRole role, boolean active) {
        ensureSeedUsers();
        int updated = template.inTransaction(WRITE,
                handle -> handle.attach(LocalAuthDAO.class).updateUserRole(userId, role.name(), active));
        if (updated == 0) {
            return Optional.empty();
        }
        return findById(userId);
    }

    public CreateApiKeyResponse createApiKey(LocalUser owner, String name, LocalRole requestedRole) {
        ensureSeedUsers();
        LocalRole effectiveRole = (requestedRole != null && LocalRole.ADMIN.name().equals(owner.role()))
                ? requestedRole
                : LocalRole.fromString(owner.role());
        String rawKey = LocalJwtUtil.generateApiKey();
        String keyHash = LocalJwtUtil.hashApiKey(rawKey);
        String keyPrefix = rawKey.substring(0, Math.min(12, rawKey.length())) + "...";
        String id = UUID.randomUUID().toString();

        template.inTransaction(WRITE, handle -> {
            handle.attach(LocalAuthDAO.class).insertApiKey(
                    id,
                    owner.id(),
                    name.trim(),
                    keyPrefix,
                    keyHash,
                    effectiveRole.name(),
                    owner.workspaceId(),
                    owner.workspaceName());
            return null;
        });

        LocalApiKeyView keyView = template.inTransaction(READ_ONLY,
                handle -> handle.attach(LocalAuthDAO.class).findActiveApiKeyByHash(keyHash)).orElseThrow();
        return CreateApiKeyResponse.builder()
                .apiKey(keyView)
                .rawKey(rawKey)
                .build();
    }

    public Optional<LocalApiKeyView> findActiveApiKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) {
            return Optional.empty();
        }
        ensureSeedUsers();
        String keyHash = LocalJwtUtil.hashApiKey(rawKey.trim());
        Optional<LocalApiKeyView> found = template.inTransaction(READ_ONLY,
                handle -> handle.attach(LocalAuthDAO.class).findActiveApiKeyByHash(keyHash));
        found.ifPresent(key -> {
            try {
                template.inTransaction(WRITE, handle -> {
                    handle.attach(LocalAuthDAO.class).touchApiKey(key.id());
                    return null;
                });
            } catch (Exception ignored) {
            }
        });
        return found;
    }

    public List<LocalApiKeyView> listApiKeys(LocalUser user) {
        ensureSeedUsers();
        boolean isAdmin = LocalRole.ADMIN.name().equalsIgnoreCase(user.role());
        return template.inTransaction(READ_ONLY, handle -> isAdmin
                ? handle.attach(LocalAuthDAO.class).listAllApiKeys()
                : handle.attach(LocalAuthDAO.class).listApiKeysByUser(user.id()));
    }

    public boolean revokeApiKey(String keyId, LocalUser actor) {
        boolean isAdmin = LocalRole.ADMIN.name().equalsIgnoreCase(actor.role());
        int updated = template.inTransaction(WRITE,
                handle -> handle.attach(LocalAuthDAO.class).revokeApiKey(keyId, actor.id(), isAdmin));
        return updated > 0;
    }
}

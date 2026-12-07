package com.comet.opik.infrastructure.auth;

import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalApiKeyView;
import com.comet.opik.infrastructure.auth.LocalAuthModels.LocalUser;
import org.jdbi.v3.core.mapper.RowMapper;
import org.jdbi.v3.core.statement.StatementContext;
import org.jdbi.v3.sqlobject.config.RegisterRowMapper;
import org.jdbi.v3.sqlobject.customizer.Bind;
import org.jdbi.v3.sqlobject.statement.SqlQuery;
import org.jdbi.v3.sqlobject.statement.SqlUpdate;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

@RegisterRowMapper(LocalAuthDAO.LocalUserRowMapper.class)
@RegisterRowMapper(LocalAuthDAO.LocalApiKeyRowMapper.class)
public interface LocalAuthDAO {

    @SqlQuery("SELECT COUNT(*) FROM local_users")
    long countUsers();

    @SqlUpdate("""
            INSERT INTO local_users (id, username, email, password_hash, role, workspace_id, workspace_name, active)
            VALUES (:id, :username, :email, :passwordHash, :role, :workspaceId, :workspaceName, :active)
            """)
    void insertUser(
            @Bind("id") String id,
            @Bind("username") String username,
            @Bind("email") String email,
            @Bind("passwordHash") String passwordHash,
            @Bind("role") String role,
            @Bind("workspaceId") String workspaceId,
            @Bind("workspaceName") String workspaceName,
            @Bind("active") boolean active);

    @SqlQuery("""
            SELECT id, username, email, password_hash, role, workspace_id, workspace_name, active, created_at
            FROM local_users
            WHERE LOWER(username) = LOWER(:identifier) OR LOWER(email) = LOWER(:identifier)
            LIMIT 1
            """)
    Optional<LocalUser> findByIdentifier(@Bind("identifier") String identifier);

    @SqlQuery("""
            SELECT id, username, email, password_hash, role, workspace_id, workspace_name, active, created_at
            FROM local_users
            WHERE id = :id
            LIMIT 1
            """)
    Optional<LocalUser> findById(@Bind("id") String id);

    @SqlQuery("""
            SELECT id, username, email, password_hash, role, workspace_id, workspace_name, active, created_at
            FROM local_users
            ORDER BY created_at ASC
            """)
    List<LocalUser> listUsers();

    @SqlUpdate("""
            UPDATE local_users
            SET role = :role, active = :active
            WHERE id = :id
            """)
    int updateUserRole(@Bind("id") String id, @Bind("role") String role, @Bind("active") boolean active);

    @SqlUpdate("""
            INSERT INTO local_api_keys (id, user_id, name, key_prefix, key_hash, role, workspace_id, workspace_name, revoked)
            VALUES (:id, :userId, :name, :keyPrefix, :keyHash, :role, :workspaceId, :workspaceName, FALSE)
            """)
    void insertApiKey(
            @Bind("id") String id,
            @Bind("userId") String userId,
            @Bind("name") String name,
            @Bind("keyPrefix") String keyPrefix,
            @Bind("keyHash") String keyHash,
            @Bind("role") String role,
            @Bind("workspaceId") String workspaceId,
            @Bind("workspaceName") String workspaceName);

    @SqlQuery("""
            SELECT id, user_id, name, key_prefix, key_hash, role, workspace_id, workspace_name, revoked, created_at, last_used_at
            FROM local_api_keys
            WHERE key_hash = :keyHash AND revoked = FALSE
            LIMIT 1
            """)
    Optional<LocalApiKeyView> findActiveApiKeyByHash(@Bind("keyHash") String keyHash);

    @SqlQuery("""
            SELECT id, user_id, name, key_prefix, key_hash, role, workspace_id, workspace_name, revoked, created_at, last_used_at
            FROM local_api_keys
            WHERE user_id = :userId
            ORDER BY created_at DESC
            """)
    List<LocalApiKeyView> listApiKeysByUser(@Bind("userId") String userId);

    @SqlQuery("""
            SELECT id, user_id, name, key_prefix, key_hash, role, workspace_id, workspace_name, revoked, created_at, last_used_at
            FROM local_api_keys
            ORDER BY created_at DESC
            """)
    List<LocalApiKeyView> listAllApiKeys();

    @SqlUpdate("""
            UPDATE local_api_keys
            SET revoked = TRUE
            WHERE id = :id AND (user_id = :userId OR :isAdmin = TRUE)
            """)
    int revokeApiKey(@Bind("id") String id, @Bind("userId") String userId, @Bind("isAdmin") boolean isAdmin);

    @SqlUpdate("UPDATE local_api_keys SET last_used_at = CURRENT_TIMESTAMP(6) WHERE id = :id")
    void touchApiKey(@Bind("id") String id);

    class LocalUserRowMapper implements RowMapper<LocalUser> {
        @Override
        public LocalUser map(ResultSet rs, StatementContext ctx) throws SQLException {
            return LocalUser.builder()
                    .id(rs.getString("id"))
                    .username(rs.getString("username"))
                    .email(rs.getString("email"))
                    .passwordHash(rs.getString("password_hash"))
                    .role(rs.getString("role"))
                    .workspaceId(rs.getString("workspace_id"))
                    .workspaceName(rs.getString("workspace_name"))
                    .active(rs.getBoolean("active"))
                    .createdAt(toInstant(rs.getTimestamp("created_at")))
                    .build();
        }
    }

    class LocalApiKeyRowMapper implements RowMapper<LocalApiKeyView> {
        @Override
        public LocalApiKeyView map(ResultSet rs, StatementContext ctx) throws SQLException {
            return LocalApiKeyView.builder()
                    .id(rs.getString("id"))
                    .userId(rs.getString("user_id"))
                    .name(rs.getString("name"))
                    .keyPrefix(rs.getString("key_prefix"))
                    .keyHash(rs.getString("key_hash"))
                    .role(rs.getString("role"))
                    .workspaceId(rs.getString("workspace_id"))
                    .workspaceName(rs.getString("workspace_name"))
                    .revoked(rs.getBoolean("revoked"))
                    .createdAt(toInstant(rs.getTimestamp("created_at")))
                    .lastUsedAt(toInstant(rs.getTimestamp("last_used_at")))
                    .build();
        }
    }

    private static Instant toInstant(Timestamp ts) {
        return ts != null ? ts.toInstant() : null;
    }
}

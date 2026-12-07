package com.comet.opik.infrastructure.auth;

import com.comet.opik.api.WorkspaceUserPermissions;
import com.comet.opik.domain.ProjectService;
import com.comet.opik.domain.WorkspacePermissionsService;
import jakarta.inject.Provider;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;
import org.apache.commons.lang3.StringUtils;

import java.util.Arrays;
import java.util.List;
import java.util.Set;

@RequiredArgsConstructor
public class LocalAuthWorkspacePermissionsService implements WorkspacePermissionsService {

    private final @NonNull Provider<RequestContext> requestContextProvider;

    @Override
    public WorkspaceUserPermissions getPermissions(@NonNull String apiKey, @NonNull String workspaceName) {
        return buildFromContext(workspaceName);
    }

    @Override
    public WorkspaceUserPermissions getPermissionsBySession(@NonNull String sessionToken,
            @NonNull String workspaceName) {
        return buildFromContext(workspaceName);
    }

    @Override
    public WorkspaceUserPermissions getPermissionsByUsername(@NonNull String userName,
            @NonNull String workspaceName) {
        return buildFromContext(workspaceName);
    }

    private WorkspaceUserPermissions buildFromContext(String workspaceName) {
        RequestContext ctx = requestContextProvider.get();
        String userName = StringUtils.defaultIfBlank(ctx.getUserName(), ProjectService.DEFAULT_USER);
        Set<String> granted = ctx.getPermissions();
        if (granted == null || granted.isEmpty()) {
            granted = LocalRole.ADMIN.permissionValues();
        }
        Set<String> finalGranted = granted;
        List<WorkspaceUserPermissions.Permission> permissions = Arrays.stream(WorkspaceUserPermission.values())
                .map(p -> WorkspaceUserPermissions.Permission.builder()
                        .permissionName(p.getValue())
                        .permissionValue(Boolean.toString(finalGranted.contains(p.getValue())))
                        .build())
                .toList();

        return WorkspaceUserPermissions.builder()
                .userName(userName)
                .workspaceName(StringUtils.defaultIfBlank(workspaceName, ProjectService.DEFAULT_WORKSPACE_NAME))
                .permissions(permissions)
                .build();
    }
}

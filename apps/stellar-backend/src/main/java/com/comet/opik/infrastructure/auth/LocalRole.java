package com.comet.opik.infrastructure.auth;

import com.comet.opik.api.WorkspaceUserPermissions;
import lombok.Getter;
import lombok.RequiredArgsConstructor;

import java.util.Arrays;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

@Getter
@RequiredArgsConstructor
public enum LocalRole {
    ADMIN(EnumSet.allOf(WorkspaceUserPermission.class)),
    DEVELOPER(EnumSet.of(
            WorkspaceUserPermission.PROJECT_CREATE,
            WorkspaceUserPermission.PROJECT_DATA_VIEW,
            WorkspaceUserPermission.TRACE_SPAN_THREAD_LOG,
            WorkspaceUserPermission.TRACE_SPAN_THREAD_ANNOTATE,
            WorkspaceUserPermission.TRACE_DELETE,
            WorkspaceUserPermission.ONLINE_EVALUATION_RULE_UPDATE,
            WorkspaceUserPermission.ALERT_UPDATE,
            WorkspaceUserPermission.ORIGINAL_DATA_VIEW,
            WorkspaceUserPermission.DASHBOARD_VIEW,
            WorkspaceUserPermission.DASHBOARD_CREATE,
            WorkspaceUserPermission.DASHBOARD_EDIT,
            WorkspaceUserPermission.DASHBOARD_DELETE,
            WorkspaceUserPermission.EXPERIMENT_VIEW,
            WorkspaceUserPermission.EXPERIMENT_CREATE,
            WorkspaceUserPermission.DATASET_VIEW,
            WorkspaceUserPermission.DATASET_CREATE,
            WorkspaceUserPermission.DATASET_EDIT,
            WorkspaceUserPermission.DATASET_DELETE,
            WorkspaceUserPermission.ANNOTATION_QUEUE_VIEW,
            WorkspaceUserPermission.ANNOTATION_QUEUE_CREATE,
            WorkspaceUserPermission.ANNOTATION_QUEUE_ANNOTATE,
            WorkspaceUserPermission.ANNOTATION_QUEUE_EDIT,
            WorkspaceUserPermission.ANNOTATION_QUEUE_RESULTS_EXPORT,
            WorkspaceUserPermission.PROMPT_VIEW,
            WorkspaceUserPermission.PROMPT_CREATE,
            WorkspaceUserPermission.PROMPT_EDIT,
            WorkspaceUserPermission.PROMPT_DELETE,
            WorkspaceUserPermission.OPTIMIZATION_RUN_VIEW,
            WorkspaceUserPermission.OPTIMIZATION_STUDIO_USE,
            WorkspaceUserPermission.GENERATIVE_UI_VIEW,
            WorkspaceUserPermission.GENERATIVE_UI_CREATE,
            WorkspaceUserPermission.GENERATIVE_UI_EDIT,
            WorkspaceUserPermission.GENERATIVE_UI_DELETE)),
    ANNOTATOR(EnumSet.of(
            WorkspaceUserPermission.PROJECT_DATA_VIEW,
            WorkspaceUserPermission.ORIGINAL_DATA_VIEW,
            WorkspaceUserPermission.TRACE_SPAN_THREAD_ANNOTATE,
            WorkspaceUserPermission.DATASET_VIEW,
            WorkspaceUserPermission.ANNOTATION_QUEUE_VIEW,
            WorkspaceUserPermission.ANNOTATION_QUEUE_ANNOTATE,
            WorkspaceUserPermission.ANNOTATION_QUEUE_RESULTS_EXPORT));

    private final Set<WorkspaceUserPermission> permissions;

    public Set<String> permissionValues() {
        return permissions.stream()
                .map(WorkspaceUserPermission::getValue)
                .collect(Collectors.toUnmodifiableSet());
    }

    public List<WorkspaceUserPermissions.Permission> toPermissionList() {
        return Arrays.stream(WorkspaceUserPermission.values())
                .map(p -> WorkspaceUserPermissions.Permission.builder()
                        .permissionName(p.getValue())
                        .permissionValue(Boolean.toString(permissions.contains(p)))
                        .build())
                .toList();
    }

    public static LocalRole fromString(String raw) {
        if (raw == null || raw.isBlank()) {
            return DEVELOPER;
        }
        try {
            return LocalRole.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            return DEVELOPER;
        }
    }
}

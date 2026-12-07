import React, { useEffect, useMemo } from "react";
import { Navigate, useLocation } from "@tanstack/react-router";
import { PermissionsProvider as BasePermissionsProvider } from "@/contexts/PermissionsContext";
import { DEFAULT_PERMISSIONS, Permissions, PermissionsContextValue } from "@/types/permissions";
import { useLocalAuthSessionQuery } from "@/api/auth/useLocalAuth";
import { LocalAuthSession, useAuthSessionStore } from "@/store/AuthSessionStore";
import useAppStore, { useActiveProjectId } from "@/store/AppStore";
import LocalAuthScreen from "./LocalAuthScreen";

const PERMISSION_MAP: Array<[keyof Permissions, string]> = [
  ["canViewExperiments", "experiment_view"],
  ["canCreateExperiments", "experiment_create"],
  ["canViewDashboards", "dashboard_view"],
  ["canCreateDashboards", "dashboard_create"],
  ["canEditDashboards", "dashboard_edit"],
  ["canDeleteDashboards", "dashboard_delete"],
  ["canViewDatasets", "dataset_view"],
  ["canCreateDatasets", "dataset_create"],
  ["canEditDatasets", "dataset_edit"],
  ["canDeleteDatasets", "dataset_delete"],
  ["canViewProjectData", "project_data_view"],
  ["canCreateProjects", "project_create"],
  ["canDeleteProjects", "project_delete"],
  ["canCreateAnnotationQueues", "annotation_queue_create"],
  ["canEditAnnotationQueues", "annotation_queue_edit"],
  ["canDeleteAnnotationQueues", "annotation_queue_delete"],
  ["canDeleteTraces", "trace_delete"],
  ["canViewPrompts", "prompt_view"],
  ["canCreatePrompts", "prompt_create"],
  ["canEditPrompts", "prompt_edit"],
  ["canDeletePrompts", "prompt_delete"],
  ["canDeleteOptimizationRuns", "optimization_run_delete"],
  ["canConfigureWorkspaceSettings", "workspace_settings_configure"],
  ["canUpdateAIProviders", "ai_provider_update"],
  ["canViewOnlineEvaluationRules", "online_evaluation_rule_update"],
  ["canUpdateOnlineEvaluationRules", "online_evaluation_rule_update"],
  ["canViewGuardrailPolicies", "guardrail_policy_update"],
  ["canUpdateGuardrailPolicies", "guardrail_policy_update"],
  ["canViewAlerts", "alert_update"],
  ["canUpdateAlerts", "alert_update"],
  ["canAnnotateTraceSpanThread", "trace_span_thread_annotate"],
  ["canLogTraceSpanThread", "trace_span_thread_log"],
  ["canUsePlayground", "prompt_view"],
  ["canViewAgentPlayground", "prompt_view"],
  ["canUseOptimizationStudio", "optimization_studio_use"],
  ["canViewOptimizationRuns", "optimization_run_view"],
];

function buildPermissions(grantedSet: Set<string>, hasRestrictions: boolean): Permissions {
  if (!hasRestrictions) {
    return DEFAULT_PERMISSIONS.permissions;
  }
  const result = { ...DEFAULT_PERMISSIONS.permissions };
  for (const [key, permString] of PERMISSION_MAP) {
    result[key] = grantedSet.has(permString);
  }
  return result;
}

const isAnnotatorAllowedPath = (pathname: string): boolean => {
  return (
    pathname.includes("/annotation-queues") ||
    pathname.includes("/sme") ||
    pathname.endsWith("/projects") ||
    pathname.endsWith("/projects/")
  );
};

const PermissionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: session, isPending, refetch } = useLocalAuthSessionQuery();
  const setSession = useAuthSessionStore((s) => s.setSession);
  const setAppUser = useAppStore((s) => s.setUser);
  const activeWorkspaceName = useAppStore((s) => s.activeWorkspaceName) || "default";
  const activeProjectId = useActiveProjectId();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!session) return;
    setSession(session);
    if (session.authenticated && session.username) {
      setAppUser({
        apiKey: "",
        userName: session.username,
        email: session.email ?? "",
      });
    }
  }, [session, setSession, setAppUser]);

  const contextValue = useMemo<PermissionsContextValue>(() => {
    if (!session?.authenticated) {
      return {
        permissions: DEFAULT_PERMISSIONS.permissions,
        isPending,
      };
    }
    const grantedSet = new Set(session.permissions ?? []);
    return {
      permissions: buildPermissions(grantedSet, grantedSet.size > 0),
      isPending: false,
    };
  }, [session, isPending]);

  if (!isPending && session && !session.authenticated) {
    return (
      <LocalAuthScreen
        onAuthenticated={(nextSession: LocalAuthSession) => {
          setSession(nextSession);
          if (nextSession.username) {
            setAppUser({
              apiKey: "",
              userName: nextSession.username,
              email: nextSession.email ?? "",
            });
          }
          refetch();
        }}
      />
    );
  }

  const isAnnotator = session?.authenticated && session.role === "ANNOTATOR";
  const shouldRedirectAnnotator = isAnnotator && !isAnnotatorAllowedPath(pathname);

  return (
    <BasePermissionsProvider value={contextValue}>
      {shouldRedirectAnnotator ? (
        activeProjectId ? (
          <Navigate
            to="/$workspaceName/projects/$projectId/annotation-queues"
            params={{
              workspaceName: activeWorkspaceName,
              projectId: activeProjectId,
            }}
            replace
          />
        ) : (
          <Navigate
            to="/$workspaceName/projects"
            params={{ workspaceName: activeWorkspaceName }}
            replace
          />
        )
      ) : (
        children
      )}
    </BasePermissionsProvider>
  );
};

export default PermissionsProvider;

import React, { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronRight, Copy, Link2, Plus } from "lucide-react";
import copy from "clipboard-copy";
import { useAuthSessionStore } from "@/store/AuthSessionStore";
import { useWorkspaceSafetyPolicy } from "@/api/guardrails/useWorkspaceSafetyPolicy";
import { CONFIGURATION_TABS } from "@/v2/constants/configuration";

interface ProjectRightRailCardsProps {
  workspaceName: string;
  projectId: string;
}

const ProjectRightRailCards: React.FC<ProjectRightRailCardsProps> = ({
  workspaceName,
  projectId,
}) => {
  const session = useAuthSessionStore((s) => s.session);
  const { data: safetyPolicy } = useWorkspaceSafetyPolicy(workspaceName);
  const [copiedProxy, setCopiedProxy] = useState(false);

  const proxyUrl = `${window.location.origin}/api/v1/proxy`;
  const userRole = session?.role ?? "ADMIN";
  const guardrailMode = safetyPolicy?.enabled
    ? `Guardrails: ${(safetyPolicy.action ?? "redact").toUpperCase()}`
    : "Guardrails: Off";

  const handleCopyProxy = async () => {
    await copy(proxyUrl);
    setCopiedProxy(true);
    setTimeout(() => setCopiedProxy(false), 1800);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Bright Green Primary CTA Card */}
      <Link
        to="/$workspaceName/projects/$projectId/playground"
        params={{ workspaceName, projectId }}
        className="animate-studio-in studio-stagger-2 group flex items-center justify-between rounded-2xl bg-gradient-to-r from-[#17CA5D] to-[#2AE170] px-5 py-4 text-white shadow-[0_12px_28px_-8px_rgba(23,202,93,0.5)] transition-all duration-200 hover:-translate-y-0.5 hover:brightness-105"
      >
        <span className="text-sm font-semibold tracking-tight">
          Launch Prompt Playground &amp; Replay
        </span>
        <ArrowRight className="size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-1" />
      </Link>

      {/* 2. Workspace Security Status Card */}
      <section className="studio-floating-card animate-studio-in studio-stagger-3 p-5">
        <div className="text-xs font-medium text-muted-foreground">
          Workspace Security &amp; RBAC
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <div className="flex items-center justify-center rounded-xl bg-[#1877F2] px-3 py-2 text-xs font-semibold text-white shadow-xs">
            Role: {userRole}
          </div>
          <Link
            to="/$workspaceName/projects/$projectId/guardrails"
            params={{ workspaceName, projectId }}
            className="flex items-center justify-center rounded-xl bg-[#19CA5D] px-3 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
          >
            {guardrailMode}
          </Link>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-foreground">SDK &amp; CLI Keys</div>
            <div className="truncate text-[11px] text-muted-foreground">
              Scope tokens for `stellar-gate` &amp; Python SDK
            </div>
          </div>
          <Link
            to="/$workspaceName/configuration"
            params={{ workspaceName }}
            search={{ tab: CONFIGURATION_TABS.API_KEYS }}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-surface-1 px-3 py-1 text-xs font-medium text-foreground shadow-2xs transition-colors hover:border-primary/40 hover:bg-surface-2"
          >
            <Plus className="size-3 text-[#1877F2]" />
            Manage
          </Link>
        </div>
      </section>

      {/* 3. SDK / LLM Proxy Quick-Connect Card */}
      <section className="studio-floating-card animate-studio-in studio-stagger-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">Route via LLM Proxy</h3>
          <Link
            to="/$workspaceName/projects/$projectId/logs"
            params={{ workspaceName, projectId }}
            className="inline-flex items-center gap-0.5 rounded-full bg-[#1877F2] px-3 py-1 text-[11px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            Logs
            <ChevronRight className="size-3" />
          </Link>
        </div>

        <p className="mt-2 text-xs text-muted-foreground">
          Drop-in OpenAI base URL with Redis caching &amp; guardrails:
        </p>

        <div className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-surface-2 px-3 py-2">
          <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
            {proxyUrl}
          </span>
          <button
            type="button"
            onClick={handleCopyProxy}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-1 hover:text-foreground"
            aria-label="Copy LLM Proxy URL"
          >
            {copiedProxy ? (
              <Check className="size-3.5 text-emerald-500" />
            ) : (
              <Copy className="size-3.5" />
            )}
          </button>
        </div>
      </section>

      {/* 4. Test Suites & CI Regression Gate Card */}
      <section className="studio-floating-card animate-studio-in studio-stagger-5 p-5">
        <h3 className="text-sm font-semibold text-foreground">Test Suites &amp; CI Gate</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          Enforce minimum faithfulness scores, P95 latency bounds, and cost budgets before merging
          prompts.
        </p>
        <div className="mt-3.5">
          <Link
            to="/$workspaceName/projects/$projectId/datasets"
            params={{ workspaceName, projectId }}
            className="inline-flex items-center justify-center rounded-xl bg-[#1877F2] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1465D1]"
          >
            Explore Sample Datasets
          </Link>
        </div>
      </section>
    </div>
  );
};

export default ProjectRightRailCards;

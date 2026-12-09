import React, { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Copy, KeyRound, Link2, ShieldCheck } from "lucide-react";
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
  const guardrailAction = safetyPolicy?.enabled
    ? (safetyPolicy.action ?? "redact").toUpperCase()
    : "OFF";

  const handleCopyProxy = async () => {
    await copy(proxyUrl);
    setCopiedProxy(true);
    setTimeout(() => setCopiedProxy(false), 1800);
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Minimal Primary Studio CTA */}
      <Link
        to="/$workspaceName/projects/$projectId/playground"
        params={{ workspaceName, projectId }}
        className="animate-studio-in studio-stagger-2 group flex items-center justify-between rounded-xl bg-foreground px-4 py-3 text-sm font-medium text-background shadow-xs transition-all duration-150 hover:opacity-90"
      >
        <span>Open Prompt Playground</span>
        <ArrowRight className="size-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5" />
      </Link>

      {/* Workspace Security & Governance */}
      <section className="studio-floating-card animate-studio-in studio-stagger-3 p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-foreground">Security &amp; Governance</span>
          <ShieldCheck className="size-3.5 text-emerald-500" />
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-border/70 bg-surface-2/60 px-2.5 py-2">
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              RBAC Role
            </div>
            <div className="mt-0.5 text-xs font-semibold text-foreground">{userRole}</div>
          </div>
          <Link
            to="/$workspaceName/projects/$projectId/guardrails"
            params={{ workspaceName, projectId }}
            className="rounded-lg border border-border/70 bg-surface-2/60 px-2.5 py-2 transition-colors hover:border-foreground/20"
          >
            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
              Guardrails
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              {guardrailAction}
            </div>
          </Link>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-3">
          <span className="text-xs text-muted-foreground">SDK &amp; CLI tokens</span>
          <Link
            to="/$workspaceName/configuration"
            params={{ workspaceName }}
            search={{ tab: CONFIGURATION_TABS.API_KEYS }}
            className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-surface-1 px-2.5 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-surface-2"
          >
            <KeyRound className="size-3 text-muted-foreground" />
            API Keys
          </Link>
        </div>
      </section>

      {/* OpenAI-Compatible Proxy Base URL */}
      <section className="studio-floating-card animate-studio-in studio-stagger-4 p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-foreground">LLM Proxy Endpoint</h3>
          <Link
            to="/$workspaceName/projects/$projectId/logs"
            params={{ workspaceName, projectId }}
            className="text-[11px] font-medium text-primary hover:underline"
          >
            Inspect traces →
          </Link>
        </div>

        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-border/70 bg-surface-2/70 px-2.5 py-1.5">
          <Link2 className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
            {proxyUrl}
          </span>
          <button
            type="button"
            onClick={handleCopyProxy}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface-1 hover:text-foreground"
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
    </div>
  );
};

export default ProjectRightRailCards;

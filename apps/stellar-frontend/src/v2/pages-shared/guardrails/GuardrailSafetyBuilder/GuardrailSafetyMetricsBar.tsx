import React from "react";
import {
  CheckCircle2,
  Eye,
  Lock,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";

import { WorkspaceSafetyPolicy } from "@/api/guardrails/useWorkspaceSafetyPolicy";
import useAppStore from "@/store/AppStore";
import { useWorkspaceSafetyPolicy } from "@/api/guardrails/useWorkspaceSafetyPolicy";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";

interface GuardrailSafetyMetricsBarProps {
  onOpenBuilder: () => void;
}

const ACTION_BADGE_LABELS: Record<WorkspaceSafetyPolicy["action"], string> = {
  block: "Block (HTTP 400)",
  redact: "Redact Payloads",
  log_only: "Log Only",
};

const GuardrailSafetyMetricsBar: React.FC<GuardrailSafetyMetricsBarProps> = ({
  onOpenBuilder,
}) => {
  const workspaceName = useAppStore((s) => s.activeWorkspaceName);
  const { data: policy, isPending } = useWorkspaceSafetyPolicy(workspaceName);

  const metrics = policy?.metrics;
  const totalChecked = metrics?.total_checked ?? 0;
  const blockedCount = metrics?.blocked_count ?? 0;
  const redactedCount = metrics?.redacted_count ?? 0;
  const passedCount = metrics?.passed_count ?? 0;

  const activeValidatorsCount = policy
    ? [
        policy.pii_enabled,
        policy.secrets_enabled,
        policy.prompt_injection_enabled,
        policy.topic_enabled,
        policy.json_schema_enabled,
      ].filter(Boolean).length
    : 0;

  return (
    <div className="studio-card mb-4 p-4 animate-studio-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
            <ShieldAlert className="size-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Active Gateway Guardrails & Redaction
              </h2>
              {policy && (
                <span
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                    policy.enabled
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "border-border bg-muted text-muted-slate",
                  )}
                >
                  {policy.enabled
                    ? `${ACTION_BADGE_LABELS[policy.action]} · ${activeValidatorsCount} validators`
                    : "Disabled"}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-slate">
              Real-time PII masking, Secrets detection, Prompt Injection defense,
              and Schema enforcement on{" "}
              <code className="font-mono">/api/v1/proxy</code>.
            </p>
          </div>
        </div>

        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={onOpenBuilder}
        >
          <SlidersHorizontal className="mr-1.5 size-3.5" />
          Policy Builder & Test Sandbox
        </Button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <ShieldAlert className="size-3 text-rose-500" />
            Blocked
          </div>
          <div className="mt-1 text-base font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
            {isPending ? "—" : blockedCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-light-slate">HTTP 400 rejected</div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <Lock className="size-3 text-amber-500" />
            Redacted
          </div>
          <div className="mt-1 text-base font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
            {isPending ? "—" : redactedCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-light-slate">
            PII & Secrets masked
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <CheckCircle2 className="size-3 text-emerald-500" />
            Passed Cleanly
          </div>
          <div className="mt-1 text-base font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {isPending ? "—" : passedCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-light-slate tabular-nums">
            {totalChecked > 0
              ? `${Math.round((passedCount / totalChecked) * 100)}% pass rate`
              : "Awaiting traffic"}
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <Eye className="size-3 text-sky-500" />
            Total Inspected
          </div>
          <div className="mt-1 text-base font-semibold text-foreground tabular-nums">
            {isPending ? "—" : totalChecked.toLocaleString()}
          </div>
          <div className="text-[10px] text-light-slate tabular-nums">
            {(metrics?.logged_count ?? 0).toLocaleString()} log-only alerts
          </div>
        </div>
      </div>
    </div>
  );
};

export default GuardrailSafetyMetricsBar;


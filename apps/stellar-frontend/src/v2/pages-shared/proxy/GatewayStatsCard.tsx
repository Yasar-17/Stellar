import React from "react";
import { Coins, DatabaseZap, RefreshCw, Timer } from "lucide-react";

import useAppStore from "@/store/AppStore";
import useProxyStats from "@/api/proxy/useProxyStats";
import { formatCost } from "@/lib/money";
import { cn } from "@/lib/utils";

interface GatewayStatsCardProps {
  className?: string;
  compact?: boolean;
}

const GatewayStatsCard: React.FC<GatewayStatsCardProps> = ({ className, compact = false }) => {
  const workspaceName = useAppStore((s) => s.activeWorkspaceName);
  const { data: stats, isPending } = useProxyStats(workspaceName);

  const totalRequests = stats?.total_requests ?? 0;
  const cacheHits = stats?.cache_hits ?? 0;
  const hitRatePct = ((stats?.cache_hit_rate ?? Number.NaN) * 100).toFixed(1);
  const savedCost = (stats?.saved_cost_usd ?? 0) * 1000;
  const savedTokens = stats?.saved_tokens ?? 0;
  const avgLatencySavedMs = Math.round(stats?.avg_saved_latency_ms ?? 0);
  const fallbackCount = stats?.fallback_count ?? 0;

  return (
    <div className={cn("studio-card p-4 animate-studio-in", compact && "p-3.5", className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-emerald-500/10 text-emerald-500">
            <DatabaseZap className="size-3.5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              LLM Gateway & Redis Cache Savings
            </h3>
            <p className="text-[11px] text-muted-slate">
              Exact + semantic response cache via{" "}
              <code className="font-mono">/api/v1/proxy/chat/completions</code>
            </p>
          </div>
        </div>
        <span className="rounded-full border border-border bg-background/80 px-2 py-0.5 text-[10px] font-medium text-muted-slate tabular-nums">
          {isPending ? "Syncing..." : `${totalRequests.toLocaleString()} proxied calls`}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <DatabaseZap className="size-3 text-emerald-500" />
            Cache Hit Rate
          </div>
          <div className="mt-1 text-base font-semibold text-foreground tabular-nums">
            {hitRatePct}%
          </div>
          <div className="text-[10px] text-light-slate tabular-nums">
            {cacheHits.toLocaleString()} hits
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <Coins className="size-3 text-sky-500" />
            Saved Spend
          </div>
          <div className="mt-1 text-base font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {formatCost(savedCost, { noValue: "$0.00" })}
          </div>
          <div className="text-[10px] text-light-slate tabular-nums">
            {savedTokens.toLocaleString()} tokens avoided
          </div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <Timer className="size-3 text-violet-500" />
            Latency Saved
          </div>
          <div className="mt-1 text-base font-semibold text-foreground tabular-nums">
            {avgLatencySavedMs > 0 ? `${avgLatencySavedMs}ms` : "—"}
          </div>
          <div className="text-[10px] text-light-slate">Avg reduction / hit</div>
        </div>

        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center gap-1 text-[11px] text-muted-slate">
            <RefreshCw className="size-3 text-amber-500" />
            Fallbacks
          </div>
          <div className="mt-1 text-base font-semibold text-foreground tabular-nums">
            {fallbackCount.toLocaleString()}
          </div>
          <div className="text-[10px] text-light-slate">429 / 5xx failovers</div>
        </div>
      </div>
    </div>
  );
};

export default GatewayStatsCard;

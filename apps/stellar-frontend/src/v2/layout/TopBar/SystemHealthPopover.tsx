import React from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, Cpu, Database, Server, ArrowUpRight } from "lucide-react";
import api from "@/api/api";
import useProviderKeys from "@/api/provider-keys/useProviderKeys";
import { useActiveWorkspaceName } from "@/store/AppStore";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { cn } from "@/lib/utils";

type PingResult = {
  healthy: boolean;
  latencyMs: number;
  message?: string;
};

const fetchBackendHealth = async (): Promise<PingResult> => {
  const started = performance.now();
  const { data } = await api.get<{ healthy?: boolean; message?: string }>("/v1/private/health/telemetry");
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  return {
    healthy: Boolean(data?.healthy ?? true),
    latencyMs,
    message: data?.message,
  };
};

const SystemHealthPopover: React.FC = () => {
  const workspaceName = useActiveWorkspaceName();

  const { data, isPending, isError } = useQuery({
    queryKey: ["system-health-ping"],
    queryFn: fetchBackendHealth,
    refetchInterval: 30000,
    retry: 1,
  });

  const { data: providersData } = useProviderKeys(
    { workspaceName },
    { enabled: Boolean(workspaceName) },
  );

  const configuredProviders = providersData?.content ?? [];
  const isHealthy = !isError && (data?.healthy ?? false);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border/80 bg-surface-1 px-2.5 text-xs font-medium text-muted-foreground shadow-2xs transition-all duration-150 ease-studio hover:border-foreground/20 hover:text-foreground active:scale-[0.98]"
          aria-label="System health status"
        >
          <span
            className={cn(
              "size-1.5 rounded-full",
              isPending
                ? "bg-amber-500 animate-pulse"
                : isHealthy
                  ? "bg-emerald-500 shadow-[0_0_8px_#10b981] animate-beacon-pulse"
                  : "bg-rose-500 shadow-[0_0_8px_#f43f5e]",
            )}
          />
          <span className="hidden sm:inline">
            {isPending ? "Checking" : isHealthy ? "Healthy" : "Degraded"}
          </span>
          {data?.latencyMs != null && isHealthy && (
            <span className="hidden text-[11px] text-muted-foreground/80 tabular-nums md:inline">
              {data.latencyMs}ms
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="studio-glass w-72 rounded-xl border border-border/80 p-3.5 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-border/70 pb-2.5">
          <div className="flex items-center gap-2">
            <Activity className="size-3.5 text-primary" />
            <span className="comet-body-xs-accented text-foreground">System Telemetry</span>
          </div>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              isHealthy
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "bg-rose-500/10 text-rose-600 dark:text-rose-400",
            )}
          >
            {isPending ? "Checking" : isHealthy ? "All systems go" : "Offline"}
          </span>
        </div>

        <div className="mt-2.5 space-y-2 text-xs">
          <div className="flex items-center justify-between rounded-lg bg-surface-2/70 px-2.5 py-2">
            <div className="flex items-center gap-2 text-foreground">
              <Server className="size-3.5 text-sky-500" />
              <span>Stellar API</span>
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {isHealthy ? `${data?.latencyMs ?? 1}ms` : "Unreachable"}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-surface-2/70 px-2.5 py-2">
            <div className="flex items-center gap-2 text-foreground">
              <Database className="size-3.5 text-violet-500" />
              <span>ClickHouse &amp; Storage</span>
            </div>
            <span
              className={cn(
                "text-[11px] font-medium",
                isHealthy ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground",
              )}
            >
              {isHealthy ? "Connected" : "Unknown"}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-surface-2/70 px-2.5 py-2">
            <div className="flex items-center gap-2 text-foreground">
              <Cpu className="size-3.5 text-amber-500" />
              <span>AI Providers</span>
            </div>
            <Link
              to="/$workspaceName/configuration"
              params={{ workspaceName }}
              search={{ tab: "ai-provider" }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline tabular-nums"
            >
              {configuredProviders.length > 0
                ? `${configuredProviders.length} active`
                : "Configure"}
              <ArrowUpRight className="size-3" />
            </Link>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default SystemHealthPopover;

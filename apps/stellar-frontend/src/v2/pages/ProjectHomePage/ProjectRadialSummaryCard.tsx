import React from "react";
import { Info } from "lucide-react";
import { Skeleton } from "@/ui/skeleton";

interface RadialRingProps {
  percent: number;
  color: string;
  countLabel: string;
  subtitle: string;
}

const RadialRing: React.FC<RadialRingProps> = ({ percent, color, countLabel, subtitle }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/50 bg-surface-2/40 p-2.5">
      <div className="relative flex size-13 shrink-0 items-center justify-center">
        <svg width="52" height="52" viewBox="0 0 52 52" className="-rotate-90">
          <circle
            cx="26"
            cy="26"
            r={radius}
            fill="none"
            stroke="hsl(var(--border))"
            strokeWidth="3.5"
          />
          <circle
            cx="26"
            cy="26"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <span className="absolute text-[11px] font-semibold text-foreground tabular-nums">
          {clamped}%
        </span>
      </div>
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold leading-tight text-foreground tabular-nums">
          {countLabel}
        </div>
        <div className="mt-0.5 truncate text-[11px] text-muted-foreground">{subtitle}</div>
      </div>
    </div>
  );
};

interface ProjectRadialSummaryCardProps {
  timeframeLabel: string;
  cacheHitPct: number;
  proxyRequests: number;
  guardrailPassPct: number;
  guardrailsChecked: number;
  datasetCount: number;
  experimentsCount: number;
  isLoading?: boolean;
}

const ProjectRadialSummaryCard: React.FC<ProjectRadialSummaryCardProps> = ({
  timeframeLabel,
  cacheHitPct,
  proxyRequests,
  guardrailPassPct,
  guardrailsChecked,
  datasetCount,
  experimentsCount,
  isLoading = false,
}) => {
  const evalCoveragePct =
    datasetCount > 0
      ? Math.min(100, Math.round((experimentsCount / Math.max(1, datasetCount)) * 50 + 25))
      : 0;

  return (
    <section className="studio-floating-card animate-studio-in studio-stagger-5 flex flex-col justify-between p-5">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">
            Efficiency &amp; Safety Mix
          </h3>
          <span className="text-[11px] text-muted-foreground">{timeframeLabel}</span>
        </div>

        {isLoading ? (
          <div className="mt-4 grid grid-cols-1 gap-2.5">
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-lg" />
            <Skeleton className="h-14 w-full rounded-lg" />
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-2.5">
            <RadialRing
              percent={cacheHitPct}
              color="hsl(var(--primary))"
              countLabel={proxyRequests.toLocaleString()}
              subtitle="Semantic Cache Hits"
            />
            <RadialRing
              percent={guardrailPassPct}
              color="#10B981"
              countLabel={guardrailsChecked.toLocaleString()}
              subtitle="Guardrail Safe Checks"
            />
            <RadialRing
              percent={evalCoveragePct}
              color="#64748B"
              countLabel={`${datasetCount}`}
              subtitle="Active Datasets"
            />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center gap-1.5 border-t border-border/60 pt-3 text-[11px] text-muted-foreground">
        <Info className="size-3.5 shrink-0 text-muted-foreground/70" />
        <span className="truncate">Live Redis cache, Guardrails &amp; dataset coverage.</span>
      </div>
    </section>
  );
};

export default ProjectRadialSummaryCard;

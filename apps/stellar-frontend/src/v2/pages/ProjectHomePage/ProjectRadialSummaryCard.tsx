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
  const radius = 25;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-3">
      <div className="relative flex size-16 shrink-0 items-center justify-center">
        <svg width="64" height="64" viewBox="0 0 64 64" className="-rotate-90">
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="hsl(var(--border))"
            strokeWidth="5"
          />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>
        <span className="absolute text-xs font-semibold text-foreground tabular-nums">
          {clamped}%
        </span>
      </div>
      <div className="min-w-0">
        <div className="truncate text-base font-bold leading-tight text-foreground tabular-nums">
          {countLabel}
        </div>
        <div className="mt-0.5 truncate text-xs text-muted-foreground">{subtitle}</div>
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
        <h3 className="text-base font-semibold tracking-tight text-foreground">
          Quality &amp; Efficiency Mix
        </h3>
        <p className="mt-0.5 text-xs text-muted-foreground">{timeframeLabel} live summary</p>

        {isLoading ? (
          <div className="mt-5 grid grid-cols-3 gap-3">
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <RadialRing
              percent={cacheHitPct}
              color="#1877F2"
              countLabel={proxyRequests.toLocaleString()}
              subtitle="Cache Hits"
            />
            <RadialRing
              percent={guardrailPassPct}
              color="#19CA5D"
              countLabel={guardrailsChecked.toLocaleString()}
              subtitle="Guardrail Safe"
            />
            <RadialRing
              percent={evalCoveragePct}
              color="#FF7A18"
              countLabel={`${datasetCount}`}
              subtitle="Eval Datasets"
            />
          </div>
        )}
      </div>

      <div className="mt-5 flex items-start gap-2 border-t border-border/60 pt-3 text-[11px] leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/70" />
        <span>
          Live rollups combine Redis semantic cache telemetry, native guardrails verdicts, and
          seeded project datasets.
        </span>
      </div>
    </section>
  );
};

export default ProjectRadialSummaryCard;

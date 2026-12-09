import React from "react";
import { ArrowDown, ArrowUp, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";
import { PercentageTrendType } from "@/shared/PercentageTrend/PercentageTrend";

export type SparklinePoint = {
  time: string;
  value: number;
};

export type MetricAccentTone = "indigo" | "blue" | "rose" | "emerald";

type ProjectHomeKpiCardProps = {
  label: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  tone: MetricAccentTone;
  currentRaw?: number | null;
  previousRaw?: number | null;
  trend: PercentageTrendType;
  deltaUnit?: "%" | "pp";
  sparkline?: SparklinePoint[];
  active?: boolean;
  onClick?: () => void;
  isLoading?: boolean;
  staggerClass?: string;
};

const TONE_MAP: Record<MetricAccentTone, { iconBg: string; iconColor: string; stroke: string }> = {
  indigo: {
    iconBg: "bg-indigo-500/10 border-indigo-500/15",
    iconColor: "text-indigo-600 dark:text-indigo-400",
    stroke: "#6366F1",
  },
  blue: {
    iconBg: "bg-sky-500/10 border-sky-500/15",
    iconColor: "text-sky-600 dark:text-sky-400",
    stroke: "#0EA5E9",
  },
  rose: {
    iconBg: "bg-rose-500/10 border-rose-500/15",
    iconColor: "text-rose-600 dark:text-rose-400",
    stroke: "#F43F5E",
  },
  emerald: {
    iconBg: "bg-emerald-500/10 border-emerald-500/15",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    stroke: "#10B981",
  },
};

const computeDelta = (
  current: number | null | undefined,
  previous: number | null | undefined,
  unit: "%" | "pp",
): number | null => {
  if (current == null || previous == null) return null;
  if (unit === "pp") return current - previous;
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
};

const buildPolylinePath = (sparkline: SparklinePoint[], w = 72, h = 24): string => {
  if (sparkline.length < 2) {
    return `M2 ${h - 6} Q ${w * 0.35} ${h - 10}, ${w * 0.65} ${h - 8} T ${w - 2} 8`;
  }
  const vals = sparkline.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  return sparkline
    .map((pt, idx) => {
      const x = 2 + (idx / (sparkline.length - 1)) * (w - 4);
      const y = h - 3 - ((pt.value - min) / span) * (h - 6);
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
};

const ProjectHomeKpiCard: React.FC<ProjectHomeKpiCardProps> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  tone,
  currentRaw,
  previousRaw,
  trend,
  deltaUnit = "%",
  sparkline = [],
  active = false,
  onClick,
  isLoading = false,
  staggerClass,
}) => {
  const accent = TONE_MAP[tone];
  const delta = computeDelta(currentRaw, previousRaw, deltaUnit);

  if (isLoading) {
    return (
      <div className={cn("studio-floating-card p-4", staggerClass)}>
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="mt-4 h-7 w-20" />
        <Skeleton className="mt-2 h-3 w-28" />
      </div>
    );
  }

  const renderDeltaBadge = () => {
    if (delta === null || !Number.isFinite(delta)) {
      return (
        <span className="rounded-md border border-border/80 bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
          Baseline
        </span>
      );
    }
    if (Math.abs(delta) < 0.05) {
      return (
        <span className="rounded-md border border-border/80 bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
          0{deltaUnit}
        </span>
      );
    }
    const isUp = delta > 0;
    const Arrow = isUp ? ArrowUp : ArrowDown;
    const formatted = Math.abs(delta) < 1 ? Math.abs(delta).toFixed(2) : Math.abs(delta).toFixed(1);
    const isGood = trend === "direct" ? isUp : !isUp;
    return (
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
          isGood
            ? "border-emerald-500/20 bg-emerald-500/8 text-emerald-600 dark:text-emerald-400"
            : "border-rose-500/20 bg-rose-500/8 text-rose-600 dark:text-rose-400",
        )}
      >
        <Arrow className="size-2.5" />
        {parseFloat(formatted)}
        {deltaUnit}
      </span>
    );
  };

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "studio-floating-card animate-studio-in group flex w-full flex-col justify-between p-4 text-left",
        active && "border-primary/50 ring-1 ring-primary/15",
        staggerClass,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-md border",
              accent.iconBg,
            )}
          >
            <Icon className={cn("size-3.5", accent.iconColor)} />
          </span>
          <span className="truncate text-xs font-medium text-muted-foreground group-hover:text-foreground">
            {label}
          </span>
        </div>
        {renderDeltaBadge()}
      </div>

      <div className="mt-3.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-2xl font-semibold leading-none tracking-tight text-foreground tabular-nums">
            {value}
          </div>
          {subtitle && (
            <div className="mt-1.5 truncate text-[11px] text-muted-foreground tabular-nums">
              {subtitle}
            </div>
          )}
        </div>
        <svg width="72" height="24" viewBox="0 0 72 24" className="shrink-0 opacity-80">
          <path
            d={buildPolylinePath(sparkline)}
            fill="none"
            stroke={accent.stroke}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </button>
  );
};

export default ProjectHomeKpiCard;

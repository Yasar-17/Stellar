import React, { useId } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUp, ArrowUpRight, LucideIcon } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip } from "recharts";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";
import { PercentageTrendType } from "@/shared/PercentageTrend/PercentageTrend";

export type SparklinePoint = {
  time: string;
  value: number;
};

type ProjectHomeKpiCardProps = {
  label: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  accentColor: string;
  iconBgClass: string;
  iconColorClass: string;
  currentRaw?: number | null;
  previousRaw?: number | null;
  trend: PercentageTrendType;
  deltaUnit?: "%" | "pp";
  sparkline?: SparklinePoint[];
  formatTooltipValue?: (value: number) => string;
  to: string;
  params: { workspaceName: string; projectId: string };
  isLoading?: boolean;
  staggerClass?: string;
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

const ProjectHomeKpiCard: React.FC<ProjectHomeKpiCardProps> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  accentColor,
  iconBgClass,
  iconColorClass,
  currentRaw,
  previousRaw,
  trend,
  deltaUnit = "%",
  sparkline = [],
  formatTooltipValue,
  to,
  params,
  isLoading = false,
  staggerClass,
}) => {
  const gradientId = useId();
  const delta = computeDelta(currentRaw, previousRaw, deltaUnit);

  const renderDeltaBadge = () => {
    if (delta === null || !Number.isFinite(delta)) {
      return (
        <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          Baseline
        </span>
      );
    }

    if (Math.abs(delta) < 0.05) {
      return (
        <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
          0{deltaUnit}
        </span>
      );
    }

    const isUp = delta > 0;
    const isGood = trend === "direct" ? isUp : !isUp;
    const Arrow = isUp ? ArrowUp : ArrowDown;
    const formatted = Math.abs(delta) < 1 ? Math.abs(delta).toFixed(2) : Math.abs(delta).toFixed(1);

    return (
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
          isGood
            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            : "border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400",
        )}
      >
        <Arrow className="size-3" />
        {parseFloat(formatted)}
        {deltaUnit}
      </span>
    );
  };

  if (isLoading) {
    return (
      <div className={cn("studio-card rounded-xl p-4", staggerClass)}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <Skeleton className="mt-4 h-7 w-28" />
        <Skeleton className="mt-2 h-3.5 w-36" />
        <Skeleton className="mt-3 h-11 w-full rounded-md" />
      </div>
    );
  }

  return (
    <Link
      to={to}
      params={params}
      className={cn(
        "studio-card animate-studio-in group flex flex-col justify-between rounded-xl p-4",
        staggerClass,
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 transition-transform duration-150 ease-studio group-hover:scale-105",
                iconBgClass,
              )}
            >
              <Icon className={cn("size-4", iconColorClass)} />
            </span>
            <span className="comet-body-xs-accented truncate text-muted-foreground group-hover:text-foreground">
              {label}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {renderDeltaBadge()}
            <ArrowUpRight className="size-3.5 text-muted-foreground opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary group-hover:opacity-100" />
          </div>
        </div>

        <div className="mt-3.5 flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {value}
          </span>
        </div>

        {subtitle && (
          <p className="mt-1 truncate text-xs text-muted-foreground tabular-nums">{subtitle}</p>
        )}
      </div>

      <div className="mt-3 h-11 w-full">
        {sparkline.length > 1 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sparkline} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accentColor} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={accentColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                cursor={{ stroke: "hsl(var(--border))", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const raw = Number(payload[0]?.value ?? 0);
                  const display = formatTooltipValue
                    ? formatTooltipValue(raw)
                    : raw.toLocaleString();
                  return (
                    <div className="studio-glass rounded-md px-2 py-1 text-[11px] font-medium text-foreground tabular-nums">
                      {display}
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={accentColor}
                strokeWidth={1.75}
                fill={`url(#${gradientId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-end">
            <div className="h-px w-full bg-gradient-to-r from-border/30 via-border to-border/30" />
          </div>
        )}
      </div>
    </Link>
  );
};

export default ProjectHomeKpiCard;

import React from "react";
import { ArrowUp, ArrowDown, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PercentageTrendType } from "@/shared/PercentageTrend/PercentageTrend";

export type DeltaUnit = "%" | "pp";

const computeDelta = (
  current: number | null,
  previous: number | null,
  unit: DeltaUnit,
): number | undefined => {
  if (current === null && previous === null) return undefined;
  if (unit === "pp") {
    if (current === null || previous === null) return undefined;
    return current - previous;
  }
  const c = current ?? 0;
  const p = previous ?? 0;
  if (p === 0) return c === 0 ? 0 : c > 0 ? Infinity : -Infinity;
  if (c === 0) return -100;
  return ((c - p) / p) * 100;
};

const formatDeltaMagnitude = (value: number): string => {
  const abs = Math.abs(value);
  const precision = abs < 1 ? 2 : 1;
  return parseFloat(abs.toFixed(precision)).toString();
};

export type MetricCardTone = "indigo" | "rose" | "sky" | "emerald";

const TONE_CLASSES: Record<
  MetricCardTone,
  {
    iconBg: string;
    iconText: string;
    activeTopBar: string;
  }
> = {
  indigo: {
    iconBg: "border-indigo-500/20 bg-indigo-500/10",
    iconText: "text-indigo-600 dark:text-indigo-400",
    activeTopBar: "before:bg-indigo-500",
  },
  rose: {
    iconBg: "border-rose-500/20 bg-rose-500/10",
    iconText: "text-rose-600 dark:text-rose-400",
    activeTopBar: "before:bg-rose-500",
  },
  sky: {
    iconBg: "border-sky-500/20 bg-sky-500/10",
    iconText: "text-sky-600 dark:text-sky-400",
    activeTopBar: "before:bg-sky-500",
  },
  emerald: {
    iconBg: "border-emerald-500/20 bg-emerald-500/10",
    iconText: "text-emerald-600 dark:text-emerald-400",
    activeTopBar: "before:bg-emerald-500",
  },
};

export type MetricCardProps = {
  icon: LucideIcon;
  tone?: MetricCardTone;
  label: string;
  value: string;
  currentRaw?: number | null;
  previousRaw?: number | null;
  trend: PercentageTrendType;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
  hideDelta?: boolean;
  hideLabel?: boolean;
  hideValue?: boolean;
  testId?: string;
  deltaUnit?: DeltaUnit;
};

const MetricCard: React.FC<MetricCardProps> = ({
  icon: Icon,
  tone = "indigo",
  label,
  value,
  currentRaw,
  previousRaw,
  trend,
  selected = false,
  onClick,
  className,
  hideDelta = false,
  hideLabel = false,
  hideValue = false,
  testId,
  deltaUnit = "%",
}) => {
  const delta = computeDelta(currentRaw ?? null, previousRaw ?? null, deltaUnit);

  const renderChange = () => {
    if (delta === undefined || !isFinite(delta)) return null;
    if (delta === 0) {
      return <span className="text-xs text-light-slate">No changes</span>;
    }

    const isUp = delta > 0;
    const isBetter = trend === "direct" ? isUp : !isUp;
    const ChangeIcon = isUp ? ArrowUp : ArrowDown;
    const colorClass = selected
      ? isBetter
        ? "text-primary"
        : "text-chart-red"
      : "text-muted-slate";
    return (
      <span className={cn("inline-flex items-center gap-1 text-xs font-medium", colorClass)}>
        <ChangeIcon className="size-3" />
        {`${formatDeltaMagnitude(delta)}${deltaUnit}`}
      </span>
    );
  };

  const iconOnly = hideLabel && hideValue && hideDelta;
  const toneStyle = TONE_CLASSES[tone];

  return (
    <div
      className={cn(
        "relative flex h-12 cursor-pointer items-center border-b border-r border-border/80 px-4 transition-all duration-150 ease-studio last:border-r-0",
        iconOnly ? "justify-center" : "justify-between",
        selected
          ? cn(
              "bg-surface-1 before:absolute before:inset-x-0 before:top-0 before:h-[2.5px]",
              toneStyle.activeTopBar,
            )
          : "bg-surface-2/55 hover:bg-surface-1/80",
        className,
      )}
      onClick={onClick}
      data-testid={testId}
    >
      <div className={cn("flex min-w-0 items-center", iconOnly ? "gap-0" : "gap-2.5")}>
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors",
            selected ? toneStyle.iconBg : "border-border/70 bg-surface-1/80",
          )}
        >
          <Icon
            className={cn(
              "size-3.5 shrink-0",
              selected ? toneStyle.iconText : "text-muted-foreground",
            )}
          />
        </span>
        {!iconOnly && (
          <div className="flex min-w-0 items-center gap-2">
            {!hideLabel && (
              <span
                className={cn(
                  "text-xs font-medium min-w-0 truncate",
                  selected ? "text-muted-foreground" : "text-muted-slate",
                )}
              >
                {label}
              </span>
            )}
            {!hideValue && (
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums min-w-0 truncate",
                  selected ? "text-foreground" : "text-foreground/80",
                  value === "N/A" && "text-xs font-normal text-light-slate",
                )}
                data-testid={testId ? `${testId}-value` : undefined}
              >
                {value}
              </span>
            )}
            {!hideDelta && renderChange()}
          </div>
        )}
      </div>
    </div>
  );
};

export default MetricCard;

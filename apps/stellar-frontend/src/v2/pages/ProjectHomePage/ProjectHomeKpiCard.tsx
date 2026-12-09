import React from "react";
import { ArrowDown, ArrowUp, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";
import { PercentageTrendType } from "@/shared/PercentageTrend/PercentageTrend";

export type SparklinePoint = {
  time: string;
  value: number;
};

export type GradientTileVariant = "orange" | "blue" | "cyan" | "green";

type ProjectHomeKpiCardProps = {
  label: string;
  value: string;
  subtitle?: string;
  icon: LucideIcon;
  variant: GradientTileVariant;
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

const GRADIENT_STYLES: Record<GradientTileVariant, { bg: string; shadow: string; ring: string }> = {
  orange: {
    bg: "bg-gradient-to-br from-[#FF6D1A] via-[#FF881B] to-[#FFB32C]",
    shadow: "shadow-[0_12px_26px_-8px_rgba(255,122,24,0.58)]",
    ring: "ring-2 ring-orange-300/80 ring-offset-2 ring-offset-surface-1",
  },
  blue: {
    bg: "bg-gradient-to-br from-[#126BFF] via-[#2183FF] to-[#41A8FF]",
    shadow: "shadow-[0_12px_26px_-8px_rgba(22,119,255,0.52)]",
    ring: "ring-2 ring-blue-300/80 ring-offset-2 ring-offset-surface-1",
  },
  cyan: {
    bg: "bg-gradient-to-br from-[#1AC2EB] via-[#2ECDF4] to-[#5CE0FF]",
    shadow: "shadow-[0_12px_26px_-8px_rgba(30,194,230,0.48)]",
    ring: "ring-2 ring-cyan-200/80 ring-offset-2 ring-offset-surface-1",
  },
  green: {
    bg: "bg-gradient-to-br from-[#15C65A] via-[#22D66A] to-[#3CE980]",
    shadow: "shadow-[0_12px_26px_-8px_rgba(21,198,90,0.52)]",
    ring: "ring-2 ring-emerald-300/80 ring-offset-2 ring-offset-surface-1",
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

const buildPolylinePath = (sparkline: SparklinePoint[], w = 64, h = 28): string => {
  if (sparkline.length < 2) {
    return `M2 ${h - 6} Q ${w * 0.28} ${h - 16}, ${w * 0.55} ${h - 10} T ${w - 2} 5`;
  }
  const vals = sparkline.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  return sparkline
    .map((pt, idx) => {
      const x = 2 + (idx / (sparkline.length - 1)) * (w - 4);
      const y = h - 4 - ((pt.value - min) / span) * (h - 8);
      return `${idx === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
};

const TileMiniGraphic: React.FC<{
  variant: GradientTileVariant;
  sparkline: SparklinePoint[];
  currentRaw?: number | null;
}> = ({ variant, sparkline, currentRaw }) => {
  if (variant === "blue") {
    const raw = sparkline.slice(-8);
    const bars = raw.length >= 4 ? raw.map((p) => p.value) : [3, 6, 4, 8, 5, 9, 6, 7];
    const maxVal = Math.max(...bars, 1);
    return (
      <svg width="56" height="28" viewBox="0 0 56 28" className="shrink-0 opacity-90">
        {bars.slice(-7).map((v, i) => {
          const barH = Math.max(4, Math.round((v / maxVal) * 22));
          return (
            <rect
              key={i}
              x={i * 8}
              y={26 - barH}
              width="4.5"
              height={barH}
              rx="1.5"
              fill="rgba(255,255,255,0.88)"
            />
          );
        })}
      </svg>
    );
  }

  if (variant === "cyan") {
    const pct = Math.max(8, Math.min(96, 100 - (currentRaw ?? 4)));
    const r = 10;
    const c = 2 * Math.PI * r;
    const dashOffset = c - (pct / 100) * c;
    return (
      <svg width="28" height="28" viewBox="0 0 28 28" className="shrink-0 -rotate-90">
        <circle cx="14" cy="14" r={r} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="3" />
        <circle
          cx="14"
          cy="14"
          r={r}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={dashOffset}
        />
      </svg>
    );
  }

  const d = buildPolylinePath(sparkline);
  return (
    <svg width="64" height="28" viewBox="0 0 64 28" className="shrink-0 opacity-95">
      <path
        d={d}
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="62" cy="6" r="2.2" fill="#FFFFFF" />
    </svg>
  );
};

const ProjectHomeKpiCard: React.FC<ProjectHomeKpiCardProps> = ({
  label,
  value,
  subtitle,
  icon: Icon,
  variant,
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
  const styles = GRADIENT_STYLES[variant];
  const delta = computeDelta(currentRaw, previousRaw, deltaUnit);

  if (isLoading) {
    return (
      <div className={cn("rounded-xl border border-border bg-surface-2 p-4", staggerClass)}>
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="mt-4 h-7 w-20" />
        <Skeleton className="mt-2 h-3 w-28" />
      </div>
    );
  }

  const renderDeltaText = () => {
    if (delta === null || !Number.isFinite(delta)) {
      return <span className="text-[11px] font-medium text-white/85">Live</span>;
    }
    if (Math.abs(delta) < 0.05) {
      return (
        <span className="text-[11px] font-medium text-white/90 tabular-nums">0{deltaUnit}</span>
      );
    }
    const isUp = delta > 0;
    const Arrow = isUp ? ArrowUp : ArrowDown;
    const formatted = Math.abs(delta) < 1 ? Math.abs(delta).toFixed(2) : Math.abs(delta).toFixed(1);
    const isGood = trend === "direct" ? isUp : !isUp;
    return (
      <span
        className={cn(
          "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
          isGood ? "bg-white/20 text-white" : "bg-black/15 text-white",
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
        "animate-studio-in group relative flex w-full flex-col justify-between overflow-hidden rounded-xl p-4 text-left text-white transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99]",
        styles.bg,
        styles.shadow,
        active && styles.ring,
        staggerClass,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium tracking-tight text-white/90">{label}</span>
        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur-xs">
          <Icon className="size-3" />
        </span>
      </div>

      <div className="mt-3.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-[22px] font-bold leading-none tracking-tight text-white tabular-nums">
            {value}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5">
            {renderDeltaText()}
            {subtitle && (
              <span className="truncate text-[10px] font-medium text-white/80">{subtitle}</span>
            )}
          </div>
        </div>
        <TileMiniGraphic variant={variant} sparkline={sparkline} currentRaw={currentRaw} />
      </div>
    </button>
  );
};

export default ProjectHomeKpiCard;

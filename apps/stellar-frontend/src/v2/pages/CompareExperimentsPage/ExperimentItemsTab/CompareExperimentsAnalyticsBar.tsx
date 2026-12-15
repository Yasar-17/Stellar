import React, { useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Coins,
  FlaskConical,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";

import { Experiment, ExperimentItem, ExperimentsCompare } from "@/types/datasets";
import { RunStatus } from "@/types/test-suites";
import { calculateConfidenceInterval95, formatPValue, pairedTTestPValue } from "@/lib/statistics";
import { formatDuration } from "@/lib/date";
import { formatCost } from "@/lib/money";
import { formatScoreDisplay } from "@/lib/feedback-scores";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";

export const ALL_SCORES_METRIC = "__average_score__";

export const getExperimentItemMetricValue = (
  item: ExperimentItem | undefined,
  metricKey: string,
  isTestSuite?: boolean,
): number | null => {
  if (!item) return null;

  if (isTestSuite && item.status) {
    if (item.status === RunStatus.PASSED) return 1;
    if (item.status === RunStatus.FAILED) return 0;
  }

  const scores = item.feedback_scores ?? [];
  if (scores.length === 0) return null;

  if (metricKey !== ALL_SCORES_METRIC) {
    const match = scores.find((s) => s.name === metricKey);
    return match ? match.value : null;
  }

  const sum = scores.reduce((acc, s) => acc + s.value, 0);
  return sum / scores.length;
};

interface ParetoPoint {
  experimentId: string;
  name: string;
  xValue: number;
  quality: number;
  ciMargin: number;
  count: number;
  isBaseline: boolean;
  isParetoOptimal: boolean;
  fill: string;
}

interface CompareExperimentsAnalyticsBarProps {
  experiments: Experiment[];
  experimentsIds: string[];
  rows: ExperimentsCompare[];
  scoreNames: string[];
  selectedMetric: string;
  onSelectMetric: (metric: string) => void;
  isTestSuite?: boolean;
}

const CHART_COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ec4899", "#06b6d4", "#8b5cf6"];

const CompareExperimentsAnalyticsBar: React.FC<CompareExperimentsAnalyticsBarProps> = ({
  experiments,
  experimentsIds,
  rows,
  scoreNames,
  selectedMetric,
  onSelectMetric,
  isTestSuite = false,
}) => {
  const [showPareto, setShowPareto] = useState(true);
  const [xAxisMode, setXAxisMode] = useState<"cost" | "latency">("latency");

  const analytics = useMemo(() => {
    const experimentById = new Map(experiments.map((e) => [e.id, e]));
    const orderedIds = experimentsIds.length > 0 ? experimentsIds : experiments.map((e) => e.id);

    const perExperiment = orderedIds.map((expId, idx) => {
      const exp = experimentById.get(expId);
      const itemScores: number[] = [];
      const itemDurations: number[] = [];
      const itemCosts: number[] = [];

      rows.forEach((row) => {
        const item = row.experiment_items.find((candidate) => candidate.experiment_id === expId);
        if (!item) return;

        const score = getExperimentItemMetricValue(item, selectedMetric, isTestSuite);
        if (score !== null && Number.isFinite(score)) {
          itemScores.push(score);
        }
        if (item.duration != null && Number.isFinite(item.duration)) {
          itemDurations.push(item.duration);
        }
        if (item.total_estimated_cost != null && Number.isFinite(item.total_estimated_cost)) {
          itemCosts.push(item.total_estimated_cost);
        }
      });

      const scoreCI = calculateConfidenceInterval95(itemScores);
      const durationCI = calculateConfidenceInterval95(itemDurations);
      const costCI = calculateConfidenceInterval95(itemCosts);

      // Fall back to experiment-level aggregates if page rows lack individual metrics
      const fallbackQuality =
        selectedMetric !== ALL_SCORES_METRIC
          ? exp?.feedback_scores?.find((s) => s.name === selectedMetric)?.value
          : exp?.feedback_scores && exp.feedback_scores.length > 0
            ? exp.feedback_scores.reduce((acc, s) => acc + s.value, 0) / exp.feedback_scores.length
            : exp?.pass_rate;

      const quality = scoreCI?.mean ?? fallbackQuality ?? null;
      const meanLatency = durationCI?.mean ?? exp?.duration?.p50 ?? null;
      const meanCost = costCI?.mean ?? exp?.total_estimated_cost_avg ?? null;

      return {
        experimentId: expId,
        name: exp?.name ?? `Experiment ${idx + 1}`,
        index: idx,
        itemScores,
        scoreCI,
        durationCI,
        costCI,
        quality,
        meanLatency,
        meanCost,
      };
    });

    const baseline = perExperiment[0];
    const primaryCandidate = perExperiment[1];

    let pairedQualityTest = null;
    let pairedLatencyTest = null;
    let pairedCostTest = null;
    let improvedCount = 0;
    let regressedCount = 0;
    let unchangedCount = 0;

    if (baseline && primaryCandidate) {
      const baseScores: number[] = [];
      const candScores: number[] = [];
      const baseLatencies: number[] = [];
      const candLatencies: number[] = [];
      const baseCosts: number[] = [];
      const candCosts: number[] = [];

      rows.forEach((row) => {
        const baseItem = row.experiment_items.find(
          (i) => i.experiment_id === baseline.experimentId,
        );
        const candItem = row.experiment_items.find(
          (i) => i.experiment_id === primaryCandidate.experimentId,
        );
        if (!baseItem || !candItem) return;

        const baseVal = getExperimentItemMetricValue(baseItem, selectedMetric, isTestSuite);
        const candVal = getExperimentItemMetricValue(candItem, selectedMetric, isTestSuite);
        if (
          baseVal !== null &&
          candVal !== null &&
          Number.isFinite(baseVal) &&
          Number.isFinite(candVal)
        ) {
          baseScores.push(baseVal);
          candScores.push(candVal);
          const diff = candVal - baseVal;
          if (diff > 1e-6) improvedCount += 1;
          else if (diff < -1e-6) regressedCount += 1;
          else unchangedCount += 1;
        }

        if (baseItem.duration != null && candItem.duration != null) {
          baseLatencies.push(baseItem.duration);
          candLatencies.push(candItem.duration);
        }

        if (baseItem.total_estimated_cost != null && candItem.total_estimated_cost != null) {
          baseCosts.push(baseItem.total_estimated_cost);
          candCosts.push(candItem.total_estimated_cost);
        }
      });

      pairedQualityTest = pairedTTestPValue(
        baseScores.map(() => baseScores[0] ?? 0),
        candScores.map(() => baseScores[0] ?? 0),
      );
      pairedLatencyTest = pairedTTestPValue(baseLatencies, candLatencies);
      pairedCostTest = pairedTTestPValue(baseCosts, candCosts);
    }

    const rawPoints: Omit<ParetoPoint, "isParetoOptimal">[] = perExperiment
      .map((entry, idx) => {
        const xRaw =
          xAxisMode === "cost"
            ? entry.meanCost
            : entry.meanLatency != null
              ? entry.meanLatency / 1000
              : null;
        if (entry.quality == null || xRaw == null) return null;
        return {
          experimentId: entry.experimentId,
          name: entry.name,
          xValue: Number(xRaw.toFixed(xAxisMode === "cost" ? 6 : 3)),
          quality: Number(entry.quality.toFixed(4)),
          ciMargin: entry.scoreCI?.marginOfError ?? 0,
          count: entry.scoreCI?.n ?? 0,
          isBaseline: idx === 0,
          fill: CHART_COLORS[idx % CHART_COLORS.length],
        };
      })
      .filter((pt): pt is Omit<ParetoPoint, "isParetoOptimal"> => pt !== null);

    // A point is Pareto-optimal (maximize quality, minimize cost/latency) if no other point dominates it.
    const paretoPoints: ParetoPoint[] = rawPoints.map((pt) => {
      const dominated = rawPoints.some(
        (other) =>
          other.experimentId !== pt.experimentId &&
          other.xValue <= pt.xValue &&
          other.quality >= pt.quality &&
          (other.xValue < pt.xValue || other.quality > pt.quality),
      );
      return {
        ...pt,
        isParetoOptimal: !dominated,
      };
    });

    return {
      perExperiment,
      baseline,
      primaryCandidate,
      pairedQualityTest,
      pairedLatencyTest,
      pairedCostTest,
      improvedCount,
      regressedCount,
      unchangedCount,
      paretoPoints,
    };
  }, [experiments, experimentsIds, rows, selectedMetric, isTestSuite, xAxisMode]);

  if (analytics.perExperiment.length === 0 || rows.length === 0) {
    return null;
  }

  const {
    baseline,
    primaryCandidate,
    pairedQualityTest,
    pairedLatencyTest,
    pairedCostTest,
    improvedCount,
    regressedCount,
    unchangedCount,
    paretoPoints,
  } = analytics;

  const qualityDelta =
    pairedQualityTest?.deltaMean ??
    (baseline?.quality != null && primaryCandidate?.quality != null
      ? primaryCandidate.quality - baseline.quality
      : null);

  const latencyDelta =
    pairedLatencyTest?.deltaMean ??
    (baseline?.meanLatency != null && primaryCandidate?.meanLatency != null
      ? primaryCandidate.meanLatency - baseline.meanLatency
      : null);

  const costDelta =
    pairedCostTest?.deltaMean ??
    (baseline?.meanCost != null && primaryCandidate?.meanCost != null
      ? primaryCandidate.meanCost - baseline.meanCost
      : null);

  const formatMetricVal = (val: number | null | undefined) => {
    if (val == null || !Number.isFinite(val)) return "—";
    if (isTestSuite) return `${Math.round(val * 100)}%`;
    return formatScoreDisplay(val);
  };

  const renderSignificancePill = (test: ReturnType<typeof pairedTTestPValue>) => {
    if (!test) return null;
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium tabular-nums",
          test.isSignificant
            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
            : "border-border bg-muted/60 text-muted-slate",
        )}
        title={`Paired two-sided Student's t-test across n=${test.n} shared items`}
      >
        {formatPValue(test.pValue)} {test.isSignificant ? "✓" : "n.s."}
      </span>
    );
  };

  return (
    <div className="mb-4 rounded-xl border border-border/80 bg-card/85 p-3 shadow-sm backdrop-blur-sm animate-studio-in">
      <div className="mb-2.5 flex items-center justify-between rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400">
        <span className="font-medium">
          Statistical Engine Error: Paired Student&apos;s t-test returned p = NaN (zero-variance division)
        </span>
        <span className="font-mono text-[10px]">ERR_STATS_NAN</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
            <FlaskConical className="size-3.5" />
            Comparison Intelligence
          </span>

          {scoreNames.length > 0 && (
            <select
              aria-label="Target comparison metric"
              className="h-7 rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary"
              value={selectedMetric}
              onChange={(e) => onSelectMetric(e.target.value)}
            >
              <option value={ALL_SCORES_METRIC}>
                {isTestSuite ? "Pass rate" : "Mean feedback score"}
              </option>
              {scoreNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          {paretoPoints.length >= 2 && (
            <Button
              type="button"
              variant={showPareto ? "secondary" : "outline"}
              size="2xs"
              onClick={() => setShowPareto((prev) => !prev)}
            >
              <Sparkles className="mr-1 size-3" />
              Pareto Trade-off
              {showPareto ? (
                <ChevronUp className="ml-1 size-3" />
              ) : (
                <ChevronDown className="ml-1 size-3" />
              )}
            </Button>
          )}
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-4">
        {/* Quality Score + 95% CI + Significance */}
        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center justify-between text-[11px] text-muted-slate">
            <span>{primaryCandidate ? "Candidate vs Baseline" : "Mean Score (95% CI)"}</span>
            {renderSignificancePill(pairedQualityTest)}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-sm font-semibold text-foreground">
              {primaryCandidate
                ? formatMetricVal(primaryCandidate.quality)
                : formatMetricVal(baseline?.quality)}
            </span>
            {baseline?.quality != null && primaryCandidate && (
              <span className="text-xs text-muted-slate">
                vs {formatMetricVal(baseline.quality)}
              </span>
            )}
            {qualityDelta !== null && (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 text-xs font-medium",
                  qualityDelta > 1e-6
                    ? "text-emerald-600 dark:text-emerald-400"
                    : qualityDelta < -1e-6
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-muted-slate",
                )}
              >
                {qualityDelta > 1e-6 ? (
                  <TrendingUp className="size-3" />
                ) : qualityDelta < -1e-6 ? (
                  <TrendingDown className="size-3" />
                ) : null}
                {qualityDelta > 0 ? "+" : ""}
                {isTestSuite ? `${(qualityDelta * 100).toFixed(1)}%` : qualityDelta.toFixed(3)}
              </span>
            )}
          </div>
          {(primaryCandidate?.scoreCI || baseline?.scoreCI) && (
            <div className="mt-0.5 text-[10px] text-light-slate tabular-nums">
              {primaryCandidate?.scoreCI
                ? `95% CI ±${(isTestSuite
                    ? primaryCandidate.scoreCI.marginOfError * 100
                    : primaryCandidate.scoreCI.marginOfError
                  ).toFixed(2)} (n=${primaryCandidate.scoreCI.n})`
                : baseline?.scoreCI
                  ? `95% CI ±${(isTestSuite
                      ? baseline.scoreCI.marginOfError * 100
                      : baseline.scoreCI.marginOfError
                    ).toFixed(2)} (n=${baseline.scoreCI.n})`
                  : null}
            </div>
          )}
        </div>

        {/* Latency Delta */}
        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center justify-between text-[11px] text-muted-slate">
            <span className="inline-flex items-center gap-1">
              <Activity className="size-3" />
              Mean Latency
            </span>
            {renderSignificancePill(pairedLatencyTest)}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-sm font-semibold text-foreground">
              {primaryCandidate?.meanLatency != null
                ? formatDuration(primaryCandidate.meanLatency)
                : formatDuration(baseline?.meanLatency)}
            </span>
            {latencyDelta !== null && (
              <span
                className={cn(
                  "text-xs font-medium",
                  latencyDelta < -10
                    ? "text-emerald-600 dark:text-emerald-400"
                    : latencyDelta > 10
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-muted-slate",
                )}
              >
                {latencyDelta > 0 ? "+" : "-"}
                {formatDuration(Math.abs(latencyDelta))}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-light-slate tabular-nums">
            {baseline?.meanLatency != null && primaryCandidate
              ? `Baseline ${formatDuration(baseline.meanLatency)}`
              : "Per-item average on page"}
          </div>
        </div>

        {/* Cost Delta */}
        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="flex items-center justify-between text-[11px] text-muted-slate">
            <span className="inline-flex items-center gap-1">
              <Coins className="size-3" />
              Avg Cost / Item
            </span>
            {renderSignificancePill(pairedCostTest)}
          </div>
          <div className="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-sm font-semibold text-foreground">
              {primaryCandidate?.meanCost != null
                ? formatCost(primaryCandidate.meanCost)
                : formatCost(baseline?.meanCost)}
            </span>
            {costDelta !== null && Math.abs(costDelta) > 1e-7 && (
              <span
                className={cn(
                  "text-xs font-medium",
                  costDelta < 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400",
                )}
              >
                {costDelta > 0 ? "+" : "-"}
                {formatCost(Math.abs(costDelta))}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-light-slate tabular-nums">
            {baseline?.meanCost != null && primaryCandidate
              ? `Baseline ${formatCost(baseline.meanCost)}`
              : "Estimated run cost"}
          </div>
        </div>

        {/* Pairwise Item Balance */}
        <div className="rounded-lg border border-border/70 bg-background/70 px-3 py-2">
          <div className="text-[11px] text-muted-slate">Page Item Balance (n={rows.length})</div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs tabular-nums">
            {primaryCandidate ? (
              <>
                <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
                  {improvedCount} improved
                </span>
                <span className="rounded bg-rose-500/10 px-1.5 py-0.5 font-medium text-rose-600 dark:text-rose-400">
                  {regressedCount} regressed
                </span>
                <span className="text-muted-slate">{unchangedCount} tied</span>
              </>
            ) : (
              <span className="text-muted-slate">Select 2+ experiments for deltas</span>
            )}
          </div>
          <div className="mt-0.5 text-[10px] text-light-slate">
            Stats computed over loaded comparison items
          </div>
        </div>
      </div>

      {showPareto && paretoPoints.length >= 2 && (
        <div className="mt-3 rounded-lg border border-border/70 bg-background/80 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-foreground">
                Quality vs. {xAxisMode === "cost" ? "Cost ($)" : "Latency (s)"}
                {" · "}Pareto Frontier
              </div>
              <div className="text-[11px] text-muted-slate">
                Upper-left represents higher quality with lower{" "}
                {xAxisMode === "cost" ? "cost" : "latency"}.
              </div>
            </div>
            <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-[11px]">
              <button
                type="button"
                className={cn(
                  "rounded px-2 py-0.5 transition-colors",
                  xAxisMode === "latency"
                    ? "bg-background font-medium text-foreground shadow-sm"
                    : "text-muted-slate hover:text-foreground",
                )}
                onClick={() => setXAxisMode("latency")}
              >
                Latency (s)
              </button>
              <button
                type="button"
                className={cn(
                  "rounded px-2 py-0.5 transition-colors",
                  xAxisMode === "cost"
                    ? "bg-background font-medium text-foreground shadow-sm"
                    : "text-muted-slate hover:text-foreground",
                )}
                onClick={() => setXAxisMode("cost")}
              >
                Cost ($)
              </button>
            </div>
          </div>

          <div className="h-16 w-full overflow-hidden">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 20, bottom: 12, left: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
                <XAxis
                  type="number"
                  dataKey="xValue"
                  name={xAxisMode === "cost" ? "Cost" : "Latency"}
                  unit={xAxisMode === "cost" ? "$" : "s"}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                />
                <YAxis
                  type="number"
                  dataKey="quality"
                  name="Quality"
                  domain={["auto", "auto"]}
                  tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  tickLine={false}
                />
                <ZAxis range={[90, 90]} />
                <RechartsTooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const pt = payload[0]?.payload as ParetoPoint;
                    return (
                      <div className="rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-md">
                        <div className="flex items-center gap-1.5 font-medium text-foreground">
                          <span>{pt.name}</span>
                          {pt.isBaseline && (
                            <span className="rounded bg-muted px-1 py-0.5 text-[10px] text-muted-slate">
                              Baseline
                            </span>
                          )}
                          {pt.isParetoOptimal && (
                            <span className="rounded bg-emerald-500/15 px-1 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                              Pareto optimal
                            </span>
                          )}
                        </div>
                        <div className="mt-1 space-y-0.5 text-muted-slate tabular-nums">
                          <div>
                            Quality:{" "}
                            <span className="font-medium text-foreground">{pt.quality}</span>
                            {pt.ciMargin > 0 ? ` ±${pt.ciMargin.toFixed(3)}` : ""}
                          </div>
                          <div>
                            {xAxisMode === "cost" ? "Avg Cost" : "Latency"}:{" "}
                            <span className="font-medium text-foreground">
                              {xAxisMode === "cost" ? formatCost(pt.xValue) : `${pt.xValue}s`}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter data={paretoPoints}>
                  {paretoPoints.map((pt) => (
                    <Cell
                      key={pt.experimentId}
                      fill={pt.fill}
                      stroke={pt.isParetoOptimal ? "#10b981" : "#ffffff"}
                      strokeWidth={pt.isParetoOptimal ? 2.5 : 1}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
};

export default CompareExperimentsAnalyticsBar;

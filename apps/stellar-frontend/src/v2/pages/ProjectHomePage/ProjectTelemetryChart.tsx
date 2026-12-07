import React, { useId, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Check, Copy, ShieldAlert, Sparkles, Terminal, Zap } from "lucide-react";
import copy from "clipboard-copy";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/date";
import { formatCost } from "@/lib/money";
import { formatNumberInK } from "@/lib/utils";
import { ProjectStatistic } from "@/types/projects";
import { ProjectMetricDataPoint } from "@/types/projects";
import { INTERVAL_TYPE } from "@/api/projects/useProjectMetric";
import { Button } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";

export type TelemetryTabKey = "traffic" | "latency" | "cost" | "errors";

type ProjectTelemetryChartProps = {
  projectName: string;
  interval: INTERVAL_TYPE;
  trafficSeries: ProjectMetricDataPoint[];
  latencySeries: ProjectMetricDataPoint[];
  costSeries: ProjectMetricDataPoint[];
  errorsSeries: ProjectMetricDataPoint[];
  projectStats?: ProjectStatistic;
  isLoading?: boolean;
};

const TAB_CONFIG: Record<
  TelemetryTabKey,
  {
    label: string;
    color: string;
    formatter: (v: number) => string;
    tickFormatter: (v: number) => string;
  }
> = {
  traffic: {
    label: "Traffic",
    color: "var(--chart-violet)",
    formatter: (v) => `${Math.round(v).toLocaleString()} traces`,
    tickFormatter: (v) => formatNumberInK(v, 0),
  },
  latency: {
    label: "Latency",
    color: "var(--chart-teal)",
    formatter: (v) => formatDuration(v),
    tickFormatter: (v) => formatDuration(v),
  },
  cost: {
    label: "Cost",
    color: "var(--chart-blue)",
    formatter: (v) => formatCost(v, { noValue: "$0.00", precision: 4 }),
    tickFormatter: (v) => formatCost(v, { noValue: "$0", precision: 2 }),
  },
  errors: {
    label: "Errors",
    color: "var(--chart-red)",
    formatter: (v) => `${v.toFixed(2)}%`,
    tickFormatter: (v) => `${v.toFixed(0)}%`,
  },
};

const ProjectTelemetryChart: React.FC<ProjectTelemetryChartProps> = ({
  projectName,
  interval,
  trafficSeries,
  latencySeries,
  costSeries,
  errorsSeries,
  projectStats,
  isLoading = false,
}) => {
  const [activeTab, setActiveTab] = useState<TelemetryTabKey>("traffic");
  const [copiedSnippet, setCopiedSnippet] = useState(false);
  const gradientId = useId();

  const seriesMap: Record<TelemetryTabKey, ProjectMetricDataPoint[]> = useMemo(
    () => ({
      traffic: trafficSeries,
      latency: latencySeries,
      cost: costSeries,
      errors: errorsSeries,
    }),
    [trafficSeries, latencySeries, costSeries, errorsSeries],
  );

  const activeConfig = TAB_CONFIG[activeTab];

  const chartData = useMemo(
    () =>
      (seriesMap[activeTab] ?? []).map((pt) => ({
        time: pt.time,
        label:
          interval === INTERVAL_TYPE.HOURLY
            ? dayjs(pt.time).format("HH:mm")
            : dayjs(pt.time).format("MMM D"),
        fullTime: dayjs(pt.time).format("MMM D, HH:mm"),
        value: pt.value ?? 0,
      })),
    [seriesMap, activeTab, interval],
  );

  const hasAnyPoints = chartData.some((d) => d.value > 0);

  const avgFeedback = useMemo(() => {
    const scores = projectStats?.feedback_scores;
    if (!scores?.length) return null;
    const sum = scores.reduce((acc, s) => acc + s.value, 0);
    return {
      avg: (sum / scores.length).toFixed(2),
      count: scores.length,
      primaryName: scores[0]?.name,
    };
  }, [projectStats?.feedback_scores]);

  const totalTokens = projectStats?.usage?.total_tokens ?? 0;
  const guardrailsFailed = projectStats?.guardrails_failed_count ?? 0;

  const pythonSnippet = `import os, opik\nos.environ["OPIK_URL_OVERRIDE"] = "${window.location.origin}/api"\nclient = opik.Opik(project_name="${projectName}")\ntrace = client.trace(name="hello-stellar", input={"prompt": "Hi"}, output={"reply": "Hello!"})\ntrace.end()`;

  const handleCopySnippet = async () => {
    await copy(pythonSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  return (
    <section className="studio-card animate-studio-in studio-stagger-5 flex flex-col justify-between rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-primary" />
            <h2 className="comet-body-s-accented text-foreground">Telemetry &amp; Quality Pulse</h2>
            <span className="rounded-md border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
              {interval.toLowerCase()}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Real-time throughput, latency, spend, and error trends across traces
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5">
          {(Object.keys(TAB_CONFIG) as TelemetryTabKey[]).map((key) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 ease-studio",
                  active
                    ? "bg-surface-1 text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {TAB_CONFIG[key].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 h-[230px] w-full">
        {isLoading ? (
          <Skeleton className="size-full rounded-lg" />
        ) : hasAnyPoints ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={activeConfig.color} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={activeConfig.color} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="var(--chart-grid-stroke)"
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                minTickGap={24}
                tick={{ fill: "var(--chart-tick-stroke)", fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={activeConfig.tickFormatter}
                tick={{ fill: "var(--chart-tick-stroke)", fontSize: 11 }}
              />
              <Tooltip
                cursor={{ stroke: "hsl(var(--primary) / 0.35)", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0]?.payload as {
                    fullTime: string;
                    value: number;
                  };
                  return (
                    <div className="studio-glass rounded-lg px-3 py-2 text-xs">
                      <div className="text-[11px] text-muted-foreground">{point.fullTime}</div>
                      <div className="mt-0.5 font-semibold text-foreground tabular-nums">
                        {activeConfig.formatter(point.value)}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={activeConfig.color}
                strokeWidth={2}
                fill={`url(#${gradientId})`}
                activeDot={{
                  r: 4,
                  strokeWidth: 2,
                  stroke: "hsl(var(--surface-1))",
                  fill: activeConfig.color,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex size-full flex-col justify-between rounded-lg border border-dashed border-border bg-surface-2/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="size-4 text-primary" />
                <span className="comet-body-xs-accented text-foreground">
                  Send your first trace to light up live telemetry
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="2xs"
                onClick={handleCopySnippet}
                className="gap-1"
              >
                {copiedSnippet ? (
                  <>
                    <Check className="size-3 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3" />
                    Copy Python SDK
                  </>
                )}
              </Button>
            </div>
            <pre className="comet-code mt-2 overflow-x-auto rounded-md border border-border/70 bg-surface-1 p-3 text-xs leading-relaxed text-foreground">
              {pythonSnippet}
            </pre>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-2.5 border-t border-border/80 pt-3.5 sm:grid-cols-3">
        <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-surface-2/60 px-3 py-2">
          <Sparkles className="size-4 shrink-0 text-amber-500" />
          <div className="min-w-0">
            <div className="text-[11px] text-muted-foreground">Avg eval score</div>
            <div className="text-sm font-semibold text-foreground tabular-nums">
              {avgFeedback ? `${avgFeedback.avg}` : "—"}
              {avgFeedback && (
                <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                  ({avgFeedback.count} metric{avgFeedback.count > 1 ? "s" : ""})
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-surface-2/60 px-3 py-2">
          <Zap className="size-4 shrink-0 text-sky-500" />
          <div className="min-w-0">
            <div className="text-[11px] text-muted-foreground">Total tokens</div>
            <div className="text-sm font-semibold text-foreground tabular-nums">
              {totalTokens > 0 ? formatNumberInK(totalTokens, 1) : "0"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-surface-2/60 px-3 py-2">
          <ShieldAlert
            className={cn(
              "size-4 shrink-0",
              guardrailsFailed > 0 ? "text-rose-500" : "text-emerald-500",
            )}
          />
          <div className="min-w-0">
            <div className="text-[11px] text-muted-foreground">Guardrails flagged</div>
            <div className="text-sm font-semibold text-foreground tabular-nums">
              {guardrailsFailed.toLocaleString()}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default ProjectTelemetryChart;

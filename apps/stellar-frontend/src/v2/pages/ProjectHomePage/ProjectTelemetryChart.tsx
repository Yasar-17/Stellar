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
import { Activity, Check, Copy, Terminal } from "lucide-react";
import copy from "clipboard-copy";
import { cn, formatNumberInK } from "@/lib/utils";
import { formatDuration } from "@/lib/date";
import { formatCost } from "@/lib/money";
import { ProjectMetricDataPoint, ProjectStatistic } from "@/types/projects";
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
  activeTab?: TelemetryTabKey;
  onTabChange?: (tab: TelemetryTabKey) => void;
  embedded?: boolean;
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
    label: "Traces",
    color: "#6366F1",
    formatter: (v) => `${Math.round(v).toLocaleString()} traces`,
    tickFormatter: (v) => formatNumberInK(v, 0),
  },
  latency: {
    label: "Latency",
    color: "#0EA5E9",
    formatter: (v) => formatDuration(v),
    tickFormatter: (v) => formatDuration(v),
  },
  cost: {
    label: "Spend",
    color: "#10B981",
    formatter: (v) => formatCost(v, { noValue: "$0.00", precision: 4 }),
    tickFormatter: (v) => formatCost(v, { noValue: "$0", precision: 2 }),
  },
  errors: {
    label: "Errors",
    color: "#F43F5E",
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
  activeTab: controlledTab,
  onTabChange,
  embedded = false,
  isLoading = false,
}) => {
  const [internalTab, setInternalTab] = useState<TelemetryTabKey>("traffic");
  const activeTab = controlledTab ?? internalTab;
  const handleSelectTab = (tab: TelemetryTabKey) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalTab(tab);
    }
  };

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
        fullTime: dayjs(pt.time).format("MMM D · HH:mm"),
        value: pt.value ?? 0,
      })),
    [seriesMap, activeTab, interval],
  );

  const hasAnyPoints = chartData.some((d) => d.value > 0);

  const pythonSnippet = `import os, opik\nos.environ["OPIK_URL_OVERRIDE"] = "${window.location.origin}/api"\nclient = opik.Opik(project_name="${projectName}")\ntrace = client.trace(name="hello-stellar", input={"prompt": "Hi"}, output={"reply": "Hello!"})\ntrace.end()`;

  const handleCopySnippet = async () => {
    await copy(pythonSnippet);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 1800);
  };

  return (
    <div
      className={cn(
        "flex flex-col justify-between",
        !embedded && "studio-floating-card animate-studio-in studio-stagger-5 p-5",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="size-3.5 text-muted-foreground" />
          <h3 className="text-sm font-semibold tracking-tight text-foreground">Telemetry Trend</h3>
        </div>

        <div className="inline-flex rounded-lg border border-border/70 bg-surface-2/80 p-0.5">
          {(Object.keys(TAB_CONFIG) as TelemetryTabKey[]).map((key) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectTab(key)}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150",
                  active
                    ? "bg-surface-1 text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {TAB_CONFIG[key].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 h-[68px] w-full overflow-hidden">
        {isLoading ? (
          <Skeleton className="size-full rounded-lg" />
        ) : hasAnyPoints ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={activeConfig.color} stopOpacity={0.24} />
                  <stop offset="65%" stopColor={activeConfig.color} stopOpacity={0.05} />
                  <stop offset="100%" stopColor={activeConfig.color} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="hsl(var(--border) / 0.75)"
              />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                minTickGap={24}
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={52}
                domain={[0, (dataMax: number) => (dataMax > 0 ? dataMax * 1.18 : 1)]}
                tickFormatter={activeConfig.tickFormatter}
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
              />
              <Tooltip
                cursor={{ stroke: "hsl(var(--border))", strokeDasharray: "4 4", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const point = payload[0]?.payload as {
                    fullTime: string;
                    value: number;
                  };
                  return (
                    <div className="studio-glass rounded-lg px-3 py-1.5 text-xs">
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
                strokeWidth={2.25}
                fill={`url(#${gradientId})`}
                dot={{
                  r: 2.5,
                  fill: "hsl(var(--surface-1))",
                  stroke: activeConfig.color,
                  strokeWidth: 1.75,
                }}
                activeDot={{
                  r: 4.5,
                  fill: activeConfig.color,
                  stroke: "hsl(var(--surface-1))",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex size-full flex-col justify-between rounded-lg border border-dashed border-border bg-surface-2/40 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="size-4 text-primary" />
                <span className="comet-body-xs-accented text-foreground">
                  Send a trace to light up telemetry charts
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
            <pre className="mt-2 overflow-x-auto rounded-md border border-border/70 bg-surface-1 p-3 font-mono text-[11px] leading-relaxed text-foreground">
              {pythonSnippet}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectTelemetryChart;

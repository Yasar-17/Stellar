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
import { Check, Copy, Terminal } from "lucide-react";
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
    color: "#1877F2",
    formatter: (v) => `${Math.round(v).toLocaleString()} traces`,
    tickFormatter: (v) => formatNumberInK(v, 0),
  },
  latency: {
    label: "Latency",
    color: "#1677FF",
    formatter: (v) => formatDuration(v),
    tickFormatter: (v) => formatDuration(v),
  },
  cost: {
    label: "Spend",
    color: "#15C65A",
    formatter: (v) => formatCost(v, { noValue: "$0.00", precision: 4 }),
    tickFormatter: (v) => formatCost(v, { noValue: "$0", precision: 2 }),
  },
  errors: {
    label: "Errors",
    color: "#1AC2EB",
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
        fullTime: dayjs(pt.time).format("MMM D, YYYY · HH:mm"),
        value: pt.value ?? 0,
      })),
    [seriesMap, activeTab, interval],
  );

  const hasAnyPoints = chartData.some((d) => d.value > 0);
  const periodTitle = dayjs().format("MMMM YYYY");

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
        !embedded && "studio-floating-card animate-studio-in studio-stagger-5 p-6",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h3 className="text-base font-semibold tracking-tight text-foreground">{periodTitle}</h3>
          <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {activeConfig.label}
          </span>
        </div>

        <div className="inline-flex rounded-full border border-border/80 bg-surface-2 p-0.5">
          {(Object.keys(TAB_CONFIG) as TelemetryTabKey[]).map((key) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectTab(key)}
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-medium transition-all duration-150",
                  active
                    ? "bg-surface-1 text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {TAB_CONFIG[key].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 h-[235px] w-full">
        {isLoading ? (
          <Skeleton className="size-full rounded-xl" />
        ) : hasAnyPoints ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 12, right: 12, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={activeConfig.color} stopOpacity={0.14} />
                  <stop offset="100%" stopColor={activeConfig.color} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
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
                    <div className="rounded-xl border border-border/80 bg-surface-1 px-3.5 py-2 text-xs shadow-lg">
                      <div className="text-[11px] font-medium text-muted-foreground">
                        {point.fullTime}
                      </div>
                      <div className="mt-0.5 text-sm font-bold text-foreground tabular-nums">
                        {activeConfig.formatter(point.value)}
                      </div>
                    </div>
                  );
                }}
              />
              <Area
                type="linear"
                dataKey="value"
                stroke={activeConfig.color}
                strokeWidth={2.2}
                fill={`url(#${gradientId})`}
                dot={{
                  r: 3.5,
                  fill: "#FFFFFF",
                  stroke: activeConfig.color,
                  strokeWidth: 2,
                }}
                activeDot={{
                  r: 5,
                  fill: activeConfig.color,
                  stroke: "#FFFFFF",
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex size-full flex-col justify-between rounded-xl border border-dashed border-border bg-surface-2/60 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Terminal className="size-4 text-[#1877F2]" />
                <span className="comet-body-xs-accent text-foreground">
                  Send a trace or open Datasets to populate live trend curves
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="2xs"
                onClick={handleCopySnippet}
                className="gap-1 rounded-full"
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
            <pre className="mt-2 overflow-x-auto rounded-lg bg-[#0A0C10] p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
              {pythonSnippet}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectTelemetryChart;

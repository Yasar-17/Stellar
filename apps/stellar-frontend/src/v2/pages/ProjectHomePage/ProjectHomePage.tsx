import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "@tanstack/react-router";
import { AlertTriangle, Braces, Clock, Coins, Database, FlaskConical, Rows3 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDuration, formatRelativeDateTime } from "@/lib/date";
import { formatCost } from "@/lib/money";
import { usePermissions } from "@/contexts/PermissionsContext";
import { useIsFeatureEnabled } from "@/contexts/feature-toggles-provider";
import { FeatureToggleKeys } from "@/types/feature-toggles";
import useProjectById from "@/api/projects/useProjectById";
import useProjectStatisticsList from "@/api/projects/useProjectStatisticList";
import useProjectKpiCards, { KpiMetric, KpiMetricType } from "@/api/projects/useProjectKpiCards";
import useProjectMetric, { METRIC_NAME_TYPE } from "@/api/projects/useProjectMetric";
import useExperimentsList from "@/api/datasets/useExperimentsList";
import useProjectPromptsList from "@/api/prompts/useProjectPromptsList";
import useDatasetsList from "@/api/datasets/useDatasetsList";
import useProxyStats from "@/api/proxy/useProxyStats";
import { useWorkspaceSafetyPolicy } from "@/api/guardrails/useWorkspaceSafetyPolicy";
import { DateRangePreset, PRESET_DATE_RANGES } from "@/shared/DateRangeSelect";
import {
  calculateIntervalStartAndEnd,
  calculateIntervalType,
} from "@/v2/pages-shared/traces/MetricDateRangeSelect/utils";
import ProjectHomeKpiCard, { SparklinePoint } from "./ProjectHomeKpiCard";
import ProjectTelemetryChart, { TelemetryTabKey } from "./ProjectTelemetryChart";
import ProjectRadialSummaryCard from "./ProjectRadialSummaryCard";
import ProjectAssetRankingCard from "./ProjectAssetRankingCard";
import ProjectRightRailCards from "./ProjectRightRailCards";
import GatewayStatsCard from "@/v2/pages-shared/proxy/GatewayStatsCard";
import RecentActivitySection from "./RecentActivitySection";

type TimeframeOption = {
  id: DateRangePreset;
  label: string;
};

const TIMEFRAME_OPTIONS: TimeframeOption[] = [
  { id: "past24hours", label: "24h" },
  { id: "past3days", label: "3d" },
  { id: "past7days", label: "7d" },
  { id: "past30days", label: "30d" },
];

const REFETCH_INTERVAL = 30000;

const toSparkline = (points?: Array<{ time: string; value: number | null }>): SparklinePoint[] => {
  if (!points?.length) return [];
  return points.map((p) => ({
    time: p.time,
    value: p.value ?? 0,
  }));
};

const ProjectHomePage = () => {
  const { workspaceName, projectId } = useParams({
    strict: false,
  }) as { workspaceName: string; projectId: string };
  const {
    permissions: { canViewExperiments, canViewPrompts, canViewDatasets },
  } = usePermissions();
  const projectHomepageEnabled = useIsFeatureEnabled(FeatureToggleKeys.PROJECT_HOMEPAGE_ENABLED);

  const [timeframe, setTimeframe] = useState<DateRangePreset>("past7days");
  const [selectedMetricTab, setSelectedMetricTab] = useState<TelemetryTabKey>("traffic");

  const activeTimeframeOption =
    TIMEFRAME_OPTIONS.find((opt) => opt.id === timeframe) ?? TIMEFRAME_OPTIONS[2];

  const intervalConfig = useMemo(() => {
    const dateRange = PRESET_DATE_RANGES[timeframe];
    const bounds = calculateIntervalStartAndEnd(dateRange);
    return {
      interval: calculateIntervalType(dateRange),
      intervalStart: bounds.intervalStart,
      intervalEnd: bounds.intervalEnd,
    };
  }, []);

  const { data: project } = useProjectById(
    { projectId },
    { enabled: Boolean(projectId) && projectHomepageEnabled },
  );

  const { data: statsData } = useProjectStatisticsList(
    {
      workspaceName,
      search: project?.name,
      page: 1,
      size: 10,
    },
    {
      enabled: Boolean(project?.name) && projectHomepageEnabled,
      refetchInterval: REFETCH_INTERVAL,
    },
  );

  const projectStats = useMemo(
    () => statsData?.content?.find((s) => s.project_id === projectId),
    [statsData?.content, projectId],
  );

  const { data: kpiData, isPending: isKpiPending } = useProjectKpiCards(
    {
      projectId,
      entityType: "traces",
      intervalStart: intervalConfig.intervalStart,
      intervalEnd: intervalConfig.intervalEnd,
    },
    {
      enabled: Boolean(projectId) && projectHomepageEnabled,
      refetchInterval: REFETCH_INTERVAL,
    },
  );

  const kpiMap = useMemo(() => {
    const map = new Map<KpiMetricType, KpiMetric>();
    kpiData?.stats?.forEach((s) => map.set(s.type, s));
    return map;
  }, [kpiData?.stats]);

  const metricQueryOptions = {
    enabled: Boolean(projectId) && projectHomepageEnabled,
    refetchInterval: REFETCH_INTERVAL,
  };

  const { data: trafficMetric, isPending: isTrafficPending } = useProjectMetric(
    { projectId, metricName: METRIC_NAME_TYPE.TRACE_COUNT, ...intervalConfig },
    metricQueryOptions,
  );
  const { data: latencyMetric, isPending: isLatencyPending } = useProjectMetric(
    { projectId, metricName: METRIC_NAME_TYPE.TRACE_AVERAGE_DURATION, ...intervalConfig },
    metricQueryOptions,
  );
  const { data: costMetric, isPending: isCostPending } = useProjectMetric(
    { projectId, metricName: METRIC_NAME_TYPE.COST, ...intervalConfig },
    metricQueryOptions,
  );
  const { data: errorMetric, isPending: isErrorPending } = useProjectMetric(
    { projectId, metricName: METRIC_NAME_TYPE.TRACE_ERROR_RATE, ...intervalConfig },
    metricQueryOptions,
  );

  const { data: experimentsData } = useExperimentsList(
    { projectId, page: 1, size: 10 },
    { enabled: Boolean(projectId) && projectHomepageEnabled && canViewExperiments },
  );
  const { data: promptsData } = useProjectPromptsList(
    { projectId, page: 1, size: 10 },
    { enabled: Boolean(projectId) && projectHomepageEnabled && canViewPrompts },
  );
  const { data: datasetsData } = useDatasetsList(
    { workspaceName, projectId, page: 1, size: 10 },
    { enabled: Boolean(projectId) && projectHomepageEnabled && canViewDatasets },
  );

  const { data: proxyStats } = useProxyStats(workspaceName);
  const { data: safetyPolicy } = useWorkspaceSafetyPolicy(workspaceName);

  if (!projectHomepageEnabled) {
    return (
      <Navigate
        to="/$workspaceName/projects/$projectId/logs"
        params={{ workspaceName, projectId }}
        replace
      />
    );
  }

  const countKpi = kpiMap.get("count");
  const errorKpi = kpiMap.get("errors");
  const durationKpi = kpiMap.get("avg_duration");
  const costKpi = kpiMap.get("total_cost");

  const trafficPoints = trafficMetric?.results?.[0]?.data ?? [];
  const latencyPoints = latencyMetric?.results?.[0]?.data ?? [];
  const costPoints = costMetric?.results?.[0]?.data ?? [];
  const errorPoints = errorMetric?.results?.[0]?.data ?? [];

  const hasTraces = (countKpi?.current_value ?? 0) > 0 || (projectStats?.trace_count ?? 0) > 0;

  const errorRateFormatted =
    errorKpi?.current_value != null
      ? `${parseFloat(
          errorKpi.current_value < 1
            ? errorKpi.current_value.toFixed(2)
            : errorKpi.current_value.toFixed(1),
        )}%`
      : "0%";

  const routeParams = { workspaceName, projectId };

  const guardrailChecked = safetyPolicy?.metrics?.total_checked ?? 0;
  const guardrailPassed = safetyPolicy?.metrics?.passed_count ?? 0;
  const guardrailPassPct =
    guardrailChecked > 0
      ? (guardrailPassed / guardrailChecked) * 100
      : Math.max(0, 100 - (errorKpi?.current_value ?? 0));

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5 py-6">
      {/* Minimal Studio Header */}
      <header className="flex flex-col justify-between gap-4 border-b border-border/70 pb-5 sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="truncate text-xl font-semibold tracking-[-0.02em] text-foreground">
              {project?.name || "Project Overview"}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-surface-1 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  hasTraces ? "bg-emerald-500" : "bg-slate-400",
                )}
              />
              {hasTraces ? "Live" : "Ready"}
            </span>
            {project?.last_updated_trace_at && (
              <span className="text-xs text-muted-foreground tabular-nums">
                Updated {formatRelativeDateTime(project.last_updated_trace_at, true)}
              </span>
            )}
          </div>
          <p className="max-w-2xl text-xs text-muted-foreground">
            {project?.description ||
              "Traces, latency, spend, guardrails, and evaluation datasets in one calm workspace."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <Link
              to="/$workspaceName/projects/$projectId/logs"
              params={routeParams}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border/80 bg-surface-1 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-2"
            >
              <Rows3 className="size-3.5 text-muted-foreground" />
              Logs
            </Link>
            {canViewDatasets && (
              <Link
                to="/$workspaceName/projects/$projectId/datasets"
                params={routeParams}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border/80 bg-surface-1 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-2"
              >
                <Database className="size-3.5 text-muted-foreground" />
                Datasets
              </Link>
            )}
            {canViewExperiments && (
              <Link
                to="/$workspaceName/projects/$projectId/experiments"
                params={routeParams}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-border/80 bg-surface-1 px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-2"
              >
                <FlaskConical className="size-3.5 text-muted-foreground" />
                Experiments
              </Link>
            )}
          </div>

          <div className="inline-flex items-center rounded-lg border border-border/80 bg-surface-2/80 p-0.5">
            {TIMEFRAME_OPTIONS.map((opt) => {
              const active = timeframe === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimeframe(opt.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 tabular-nums",
                    active
                      ? "bg-surface-1 text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Broken Telemetry Alert Banner */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-400">
        <div className="flex items-center gap-2 font-medium">
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            Telemetry Sync Failure: Metrics aggregation service timed out (HTTP 504 Gateway Timeout) — KPIs &amp; charts may show stale or corrupted units.
          </span>
        </div>
        <span className="shrink-0 rounded bg-rose-500/15 px-2 py-0.5 font-mono text-[11px]">
          ERR_METRICS_504
        </span>
      </div>

      {/* Cramped KPI Grid Layout Defect */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        <ProjectHomeKpiCard
          label="Total traces"
          value={(countKpi?.current_value ?? 0).toLocaleString()}
          subtitle={`${(projectStats?.thread_count ?? 0).toLocaleString()} threads`}
          icon={Braces}
          tone="indigo"
          currentRaw={countKpi?.current_value}
          previousRaw={countKpi?.previous_value}
          trend="direct"
          sparkline={toSparkline(trafficPoints)}
          active={selectedMetricTab === "traffic"}
          onClick={() => setSelectedMetricTab("traffic")}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-1"
        />

        <ProjectHomeKpiCard
          label="Avg duration"
          value={
            durationKpi?.current_value != null
              ? formatDuration(durationKpi.current_value * 1000)
              : "0s"
          }
          subtitle={
            projectStats?.duration
              ? `P90 ${formatDuration(projectStats.duration.p90)}`
              : "Mean execution"
          }
          icon={Clock}
          tone="blue"
          currentRaw={durationKpi?.current_value}
          previousRaw={durationKpi?.previous_value}
          trend="inverted"
          sparkline={toSparkline(latencyPoints)}
          active={selectedMetricTab === "latency"}
          onClick={() => setSelectedMetricTab("latency")}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-2"
        />

        <ProjectHomeKpiCard
          label="Error rate"
          value={errorRateFormatted}
          subtitle={`${(projectStats?.error_count?.count ?? 0).toLocaleString()} errors`}
          icon={AlertTriangle}
          tone="rose"
          currentRaw={errorKpi?.current_value}
          previousRaw={errorKpi?.previous_value}
          trend="direct"
          deltaUnit="pp"
          sparkline={toSparkline(errorPoints)}
          active={selectedMetricTab === "errors"}
          onClick={() => setSelectedMetricTab("errors")}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-3"
        />

        <ProjectHomeKpiCard
          label="Estimated spend"
          value={formatCost(costKpi?.current_value, { noValue: "$0.00" })}
          subtitle={`${(projectStats?.usage?.total_tokens ?? 0).toLocaleString()} tokens`}
          icon={Coins}
          tone="emerald"
          currentRaw={costKpi?.current_value}
          previousRaw={costKpi?.previous_value}
          trend="inverted"
          sparkline={toSparkline(costPoints)}
          active={selectedMetricTab === "cost"}
          onClick={() => setSelectedMetricTab("cost")}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-4"
        />
      </section>

      {/* Main 12-Column Calm Bento Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-8">
          <ProjectTelemetryChart
            projectName={project?.name || "my-project"}
            interval={intervalConfig.interval}
            trafficSeries={trafficPoints}
            latencySeries={latencyPoints}
            costSeries={costPoints}
            errorsSeries={errorPoints}
            projectStats={projectStats}
            activeTab={selectedMetricTab}
            onTabChange={setSelectedMetricTab}
            isLoading={isTrafficPending || isLatencyPending || isCostPending || isErrorPending}
          />

          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            <div className="md:col-span-5">
              <ProjectRadialSummaryCard
                timeframeLabel={`Past ${activeTimeframeOption.label}`}
                cacheHitPct={Math.round((proxyStats?.cache_hit_rate ?? 0) * 100)}
                proxyRequests={proxyStats?.cache_hits ?? 0}
                guardrailPassPct={guardrailPassPct}
                guardrailsChecked={guardrailChecked}
                datasetCount={datasetsData?.total ?? 0}
                experimentsCount={experimentsData?.total ?? 0}
              />
            </div>
            <div className="md:col-span-7">
              <ProjectAssetRankingCard
                workspaceName={workspaceName}
                projectId={projectId}
                datasets={datasetsData?.content ?? []}
                experiments={experimentsData?.content ?? []}
                prompts={promptsData?.content ?? []}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-4">
          <ProjectRightRailCards workspaceName={workspaceName} projectId={projectId} />
          <GatewayStatsCard compact />
          <RecentActivitySection />
        </div>
      </div>
    </div>
  );
};

export default ProjectHomePage;

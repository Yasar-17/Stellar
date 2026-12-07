import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowUpRight,
  Blocks,
  Braces,
  ChartLine,
  Clock,
  Coins,
  FlaskConical,
  Rows3,
} from "lucide-react";
import { buttonVariants } from "@/ui/button";
import { cn } from "@/lib/utils";
import { formatDuration, formatRelativeDateTime } from "@/lib/date";
import { formatCost } from "@/lib/money";
import { useLoggedInUserName } from "@/store/AppStore";
import { usePermissions } from "@/contexts/PermissionsContext";
import { useIsFeatureEnabled } from "@/contexts/feature-toggles-provider";
import { FeatureToggleKeys } from "@/types/feature-toggles";
import usePluginsStore from "@/store/PluginsStore";
import useProjectById from "@/api/projects/useProjectById";
import useProjectStatisticsList from "@/api/projects/useProjectStatisticList";
import useProjectKpiCards, { KpiMetric, KpiMetricType } from "@/api/projects/useProjectKpiCards";
import useProjectMetric, { METRIC_NAME_TYPE } from "@/api/projects/useProjectMetric";
import useExperimentsList from "@/api/datasets/useExperimentsList";
import useProjectPromptsList from "@/api/prompts/useProjectPromptsList";
import useDatasetsList from "@/api/datasets/useDatasetsList";
import { DateRangePreset, PRESET_DATE_RANGES } from "@/shared/DateRangeSelect";
import {
  calculateIntervalStartAndEnd,
  calculateIntervalType,
} from "@/v2/pages-shared/traces/MetricDateRangeSelect/utils";
import DailyBriefingSection from "./DailyBriefing/DailyBriefingSection";
import RecentActivitySection from "./RecentActivitySection";
import ProjectHomeKpiCard, { SparklinePoint } from "./ProjectHomeKpiCard";
import ProjectTelemetryChart from "./ProjectTelemetryChart";
import ProjectInventoryStrip from "./ProjectInventoryStrip";
import GatewayStatsCard from "@/v2/pages-shared/proxy/GatewayStatsCard";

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
  const userName = useLoggedInUserName();
  const {
    permissions: {
      canViewDashboards,
      canViewExperiments,
      canViewPrompts,
      canViewDatasets,
      canUsePlayground,
    },
  } = usePermissions();
  const isOllieAvailable = !!usePluginsStore((state) => state.AssistantSidebar);
  const projectHomepageEnabled = useIsFeatureEnabled(FeatureToggleKeys.PROJECT_HOMEPAGE_ENABLED);

  const [timeframe, setTimeframe] = useState<DateRangePreset>("past7days");

  const intervalConfig = useMemo(() => {
    const dateRange = PRESET_DATE_RANGES[timeframe];
    const bounds = calculateIntervalStartAndEnd(dateRange);
    return {
      interval: calculateIntervalType(dateRange),
      intervalStart: bounds.intervalStart,
      intervalEnd: bounds.intervalEnd,
    };
  }, [timeframe]);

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
    {
      projectId,
      metricName: METRIC_NAME_TYPE.TRACE_COUNT,
      ...intervalConfig,
    },
    metricQueryOptions,
  );

  const { data: latencyMetric, isPending: isLatencyPending } = useProjectMetric(
    {
      projectId,
      metricName: METRIC_NAME_TYPE.TRACE_AVERAGE_DURATION,
      ...intervalConfig,
    },
    metricQueryOptions,
  );

  const { data: costMetric, isPending: isCostPending } = useProjectMetric(
    {
      projectId,
      metricName: METRIC_NAME_TYPE.COST,
      ...intervalConfig,
    },
    metricQueryOptions,
  );

  const { data: errorMetric, isPending: isErrorPending } = useProjectMetric(
    {
      projectId,
      metricName: METRIC_NAME_TYPE.TRACE_ERROR_RATE,
      ...intervalConfig,
    },
    metricQueryOptions,
  );

  const { data: experimentsData, isPending: isExpPending } = useExperimentsList(
    {
      projectId,
      page: 1,
      size: 1,
    },
    {
      enabled: Boolean(projectId) && projectHomepageEnabled && canViewExperiments,
    },
  );

  const { data: promptsData, isPending: isPromptsPending } = useProjectPromptsList(
    {
      projectId,
      page: 1,
      size: 1,
    },
    {
      enabled: Boolean(projectId) && projectHomepageEnabled && canViewPrompts,
    },
  );

  const { data: datasetsData, isPending: isDatasetsPending } = useDatasetsList(
    {
      workspaceName,
      projectId,
      page: 1,
      size: 1,
    },
    {
      enabled: Boolean(projectId) && projectHomepageEnabled && canViewDatasets,
    },
  );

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

  const latencySubtext = projectStats?.duration
    ? `P50 ${formatDuration(projectStats.duration.p50)} · P90 ${formatDuration(
        projectStats.duration.p90,
      )} · P99 ${formatDuration(projectStats.duration.p99)}`
    : "Mean execution latency";

  const errorRateFormatted =
    errorKpi?.current_value != null
      ? `${parseFloat(
          errorKpi.current_value < 1
            ? errorKpi.current_value.toFixed(2)
            : errorKpi.current_value.toFixed(1),
        )}%`
      : "0%";

  const errorsCountSub =
    projectStats?.error_count?.count != null
      ? `${projectStats.error_count.count.toLocaleString()} failed traces`
      : "Trace failure ratio";

  const tokensSub = projectStats?.usage
    ? `${projectStats.usage.prompt_tokens.toLocaleString()} in · ${projectStats.usage.completion_tokens.toLocaleString()} out`
    : "Estimated model spend";

  const routeParams = { workspaceName, projectId };

  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-5 py-6">
      {/* Hero Pulse Banner */}
      <header className="studio-hero-glow animate-studio-in rounded-2xl p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2/80 px-2.5 py-0.5 text-[11px] font-medium text-foreground">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    hasTraces
                      ? "bg-emerald-500 shadow-[0_0_8px_#10b981] animate-beacon-pulse"
                      : "bg-primary",
                  )}
                />
                {hasTraces ? "Live Telemetry" : "Workspace Ready"}
              </span>

              {project?.last_updated_trace_at && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  Last trace {formatRelativeDateTime(project.last_updated_trace_at, true)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {project?.name || "Project Overview"}
              </h1>
              {userName && (
                <span className="text-sm text-muted-foreground">· Welcome back, {userName}</span>
              )}
            </div>

            {project?.description ? (
              <p className="max-w-2xl text-sm text-muted-foreground">{project.description}</p>
            ) : (
              <p className="max-w-2xl text-sm text-muted-foreground">
                Monitor live LLM traffic, latency percentiles, cost efficiency, and recent
                experiment activity in one cockpit.
              </p>
            )}
          </div>

          <div className="flex flex-col items-start gap-3 sm:items-end">
            {/* Timeframe Switcher */}
            <div className="inline-flex items-center rounded-lg border border-border bg-surface-2/90 p-0.5">
              {TIMEFRAME_OPTIONS.map((opt) => {
                const active = timeframe === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTimeframe(opt.id)}
                    className={cn(
                      "rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150 ease-studio tabular-nums",
                      active
                        ? "bg-surface-1 text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* Quick Launch Action Strip */}
            <div className="flex flex-wrap items-center gap-2">
              {canUsePlayground && (
                <Link
                  to="/$workspaceName/projects/$projectId/playground"
                  params={routeParams}
                  className={cn(buttonVariants({ variant: "default", size: "xs" }), "gap-1.5")}
                >
                  <Blocks className="size-3.5" />
                  Playground
                </Link>
              )}
              <Link
                to="/$workspaceName/projects/$projectId/logs"
                params={routeParams}
                className={cn(
                  buttonVariants({ variant: "outline", size: "xs" }),
                  "gap-1.5 bg-surface-1",
                )}
              >
                <Rows3 className="size-3.5" />
                Logs
                <ArrowUpRight className="size-3 text-muted-foreground" />
              </Link>
              {canViewDashboards && (
                <Link
                  to="/$workspaceName/projects/$projectId/dashboards"
                  params={routeParams}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "xs" }),
                    "gap-1.5 bg-surface-1",
                  )}
                >
                  <ChartLine className="size-3.5" />
                  Dashboards
                </Link>
              )}
              {canViewExperiments && (
                <Link
                  to="/$workspaceName/projects/$projectId/experiments"
                  params={routeParams}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "xs" }),
                    "gap-1.5 bg-surface-1",
                  )}
                >
                  <FlaskConical className="size-3.5" />
                  Experiments
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* 4-Column Animated KPI Bento Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <ProjectHomeKpiCard
          label="Total traces"
          value={(countKpi?.current_value ?? 0).toLocaleString()}
          subtitle={`${(projectStats?.thread_count ?? 0).toLocaleString()} conversation threads`}
          icon={Braces}
          accentColor="var(--chart-violet)"
          iconBgClass="bg-violet-500/10"
          iconColorClass="text-violet-500"
          currentRaw={countKpi?.current_value}
          previousRaw={countKpi?.previous_value}
          trend="direct"
          sparkline={toSparkline(trafficPoints)}
          formatTooltipValue={(v) => `${Math.round(v).toLocaleString()} traces`}
          to="/$workspaceName/projects/$projectId/logs"
          params={routeParams}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-1"
        />

        <ProjectHomeKpiCard
          label="Avg duration"
          value={
            durationKpi?.current_value != null ? formatDuration(durationKpi.current_value) : "0s"
          }
          subtitle={latencySubtext}
          icon={Clock}
          accentColor="var(--chart-teal)"
          iconBgClass="bg-teal-500/10"
          iconColorClass="text-teal-500"
          currentRaw={durationKpi?.current_value}
          previousRaw={durationKpi?.previous_value}
          trend="inverted"
          sparkline={toSparkline(latencyPoints)}
          formatTooltipValue={(v) => formatDuration(v)}
          to="/$workspaceName/projects/$projectId/logs"
          params={routeParams}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-2"
        />

        <ProjectHomeKpiCard
          label="Error rate"
          value={errorRateFormatted}
          subtitle={errorsCountSub}
          icon={AlertTriangle}
          accentColor="var(--chart-red)"
          iconBgClass="bg-rose-500/10"
          iconColorClass="text-rose-500"
          currentRaw={errorKpi?.current_value}
          previousRaw={errorKpi?.previous_value}
          trend="inverted"
          deltaUnit="pp"
          sparkline={toSparkline(errorPoints)}
          formatTooltipValue={(v) => `${v.toFixed(2)}%`}
          to="/$workspaceName/projects/$projectId/logs"
          params={routeParams}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-3"
        />

        <ProjectHomeKpiCard
          label="Estimated spend"
          value={formatCost(costKpi?.current_value, { noValue: "$0.00" })}
          subtitle={tokensSub}
          icon={Coins}
          accentColor="var(--chart-blue)"
          iconBgClass="bg-sky-500/10"
          iconColorClass="text-sky-500"
          currentRaw={costKpi?.current_value}
          previousRaw={costKpi?.previous_value}
          trend="inverted"
          sparkline={toSparkline(costPoints)}
          formatTooltipValue={(v) => formatCost(v, { noValue: "$0.00", precision: 4 })}
          to="/$workspaceName/projects/$projectId/dashboards"
          params={routeParams}
          isLoading={isKpiPending}
          staggerClass="studio-stagger-4"
        />
      </section>

      {/* Main 12-Column Bento Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex flex-col gap-5 lg:col-span-7">
          {isOllieAvailable && <DailyBriefingSection />}
          <ProjectTelemetryChart
            projectName={project?.name || "my-project"}
            interval={intervalConfig.interval}
            trafficSeries={trafficPoints}
            latencySeries={latencyPoints}
            costSeries={costPoints}
            errorsSeries={errorPoints}
            projectStats={projectStats}
            isLoading={isTrafficPending || isLatencyPending || isCostPending || isErrorPending}
          />
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <ProjectInventoryStrip
            workspaceName={workspaceName}
            projectId={projectId}
            experimentsCount={experimentsData?.total}
            promptsCount={promptsData?.total}
            datasetsCount={datasetsData?.total}
            canViewExperiments={canViewExperiments}
            canViewPrompts={canViewPrompts}
            canViewDatasets={canViewDatasets}
            isLoading={isExpPending || isPromptsPending || isDatasetsPending}
          />
          <GatewayStatsCard compact />
          <RecentActivitySection />
        </div>
      </div>
    </div>
  );
};

export default ProjectHomePage;

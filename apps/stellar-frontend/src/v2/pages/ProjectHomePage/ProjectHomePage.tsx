import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  Braces,
  ChevronDown,
  Clock,
  Coins,
  MoreHorizontal,
} from "lucide-react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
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
  { id: "past24hours", label: "Last 24 Hours" },
  { id: "past3days", label: "Last 3 Days" },
  { id: "past7days", label: "Last 7 Days" },
  { id: "past30days", label: "Last 30 Days" },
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
    permissions: {
      canViewDashboards,
      canViewExperiments,
      canViewPrompts,
      canViewDatasets,
      canViewGuardrailPolicies,
    },
  } = usePermissions();
  const projectHomepageEnabled = useIsFeatureEnabled(FeatureToggleKeys.PROJECT_HOMEPAGE_ENABLED);
  const guardrailsEnabled = useIsFeatureEnabled(FeatureToggleKeys.GUARDRAILS_ENABLED);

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
    <div className="flex flex-col pb-10">
      {/* Obsidian Top Header Band (matches layered bento hero aesthetic) */}
      <header className="-mx-6 bg-[#0A0C10] px-6 pb-28 pt-5 text-white">
        <div className="mx-auto flex w-full max-w-[1380px] flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <h1 className="truncate text-xl font-semibold tracking-tight text-white">
                {project?.name || "Project Overview"}
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-zinc-200">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    hasTraces ? "bg-[#22D160] shadow-[0_0_8px_#22D160]" : "bg-sky-400",
                  )}
                />
                {hasTraces ? "Live Telemetry" : "Ready"}
              </span>
              {project?.last_updated_trace_at && (
                <span className="hidden text-xs text-zinc-400 tabular-nums sm:inline">
                  Last trace {formatRelativeDateTime(project.last_updated_trace_at, true)}
                </span>
              )}
            </div>

            <Link
              to="/$workspaceName/projects/$projectId/logs"
              params={routeParams}
              className="rounded-full p-1.5 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="More project options"
            >
              <MoreHorizontal className="size-4" />
            </Link>
          </div>

          {/* Horizontal Sub-Nav Tabs with signature active emerald underline */}
          <nav
            aria-label="Project sections"
            className="flex items-center gap-6 overflow-x-auto border-b border-white/10 pb-0 text-xs font-medium uppercase tracking-wider"
          >
            <span className="relative shrink-0 pb-3 text-white">
              Overview
              <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#22D160]" />
            </span>

            <Link
              to="/$workspaceName/projects/$projectId/logs"
              params={routeParams}
              className="shrink-0 pb-3 text-zinc-400 transition-colors hover:text-white"
            >
              Traces &amp; Logs
            </Link>

            {canViewDashboards && (
              <Link
                to="/$workspaceName/projects/$projectId/dashboards"
                params={routeParams}
                className="shrink-0 pb-3 text-zinc-400 transition-colors hover:text-white"
              >
                Dashboards
              </Link>
            )}

            {canViewExperiments && (
              <Link
                to="/$workspaceName/projects/$projectId/experiments"
                params={routeParams}
                className="shrink-0 pb-3 text-zinc-400 transition-colors hover:text-white"
              >
                Experiments
              </Link>
            )}

            {canViewDatasets && (
              <Link
                to="/$workspaceName/projects/$projectId/datasets"
                params={routeParams}
                className="shrink-0 pb-3 text-zinc-400 transition-colors hover:text-white"
              >
                Datasets
              </Link>
            )}

            {canViewPrompts && (
              <Link
                to="/$workspaceName/projects/$projectId/prompts"
                params={routeParams}
                className="shrink-0 pb-3 text-zinc-400 transition-colors hover:text-white"
              >
                Prompts
              </Link>
            )}

            {guardrailsEnabled && canViewGuardrailPolicies && (
              <Link
                to="/$workspaceName/projects/$projectId/guardrails"
                params={routeParams}
                className="shrink-0 pb-3 text-zinc-400 transition-colors hover:text-white"
              >
                Guardrails
              </Link>
            )}
          </nav>
        </div>
      </header>

      {/* Floating Asymmetric 12-Column Bento Workspace */}
      <div className="mx-auto -mt-20 grid w-full max-w-[1380px] grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Main Column (8/12) */}
        <div className="flex flex-col gap-5 lg:col-span-8">
          {/* Primary Hero Activity Card */}
          <section className="studio-floating-card animate-studio-in p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-semibold tracking-tight text-foreground">
                    Activity Level
                  </h2>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40"
                      >
                        <Activity className="size-3 text-[#1877F2]" />
                        {selectedMetricTab === "traffic"
                          ? "Traces"
                          : selectedMetricTab === "latency"
                            ? "Duration"
                            : selectedMetricTab === "cost"
                              ? "Spend"
                              : "Errors"}
                        <ChevronDown className="size-3 text-muted-foreground" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem onClick={() => setSelectedMetricTab("traffic")}>
                        Traces
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setSelectedMetricTab("latency")}>
                        Avg Duration
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setSelectedMetricTab("errors")}>
                        Error Rate
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setSelectedMetricTab("cost")}>
                        Estimated Spend
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40"
                      >
                        {activeTimeframeOption.label}
                        <ChevronDown className="size-3 text-muted-foreground" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      {TIMEFRAME_OPTIONS.map((opt) => (
                        <DropdownMenuItem key={opt.id} onClick={() => setTimeframe(opt.id)}>
                          {opt.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Volume, execution latency, and LLM cost across{" "}
                  {activeTimeframeOption.label.toLowerCase()}
                </p>
              </div>
            </div>

            {/* 4 Vibrant Gradient KPI Tiles Inside Hero Card */}
            <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              <ProjectHomeKpiCard
                label="Traces Examined"
                value={(countKpi?.current_value ?? 0).toLocaleString()}
                subtitle={`${(projectStats?.thread_count ?? 0).toLocaleString()} threads`}
                icon={Braces}
                variant="orange"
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
                label="Avg Duration"
                value={
                  durationKpi?.current_value != null
                    ? formatDuration(durationKpi.current_value)
                    : "0s"
                }
                subtitle={
                  projectStats?.duration
                    ? `P95 ${formatDuration(projectStats.duration.p90)}`
                    : "Latency"
                }
                icon={Clock}
                variant="blue"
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
                label="Error Rate"
                value={errorRateFormatted}
                subtitle={`${(projectStats?.error_count?.count ?? 0).toLocaleString()} errors`}
                icon={AlertTriangle}
                variant="cyan"
                currentRaw={errorKpi?.current_value}
                previousRaw={errorKpi?.previous_value}
                trend="inverted"
                deltaUnit="pp"
                sparkline={toSparkline(errorPoints)}
                active={selectedMetricTab === "errors"}
                onClick={() => setSelectedMetricTab("errors")}
                isLoading={isKpiPending}
                staggerClass="studio-stagger-3"
              />

              <ProjectHomeKpiCard
                label="Estimated Spend"
                value={formatCost(costKpi?.current_value, { noValue: "$0.00" })}
                subtitle={`${(projectStats?.usage?.total_tokens ?? 0).toLocaleString()} tok`}
                icon={Coins}
                variant="green"
                currentRaw={costKpi?.current_value}
                previousRaw={costKpi?.previous_value}
                trend="inverted"
                sparkline={toSparkline(costPoints)}
                active={selectedMetricTab === "cost"}
                onClick={() => setSelectedMetricTab("cost")}
                isLoading={isKpiPending}
                staggerClass="studio-stagger-4"
              />
            </div>

            {/* Integrated Blue Line Chart Directly Beneath Gradient Tiles */}
            <div className="mt-6 border-t border-border/50 pt-5">
              <ProjectTelemetryChart
                embedded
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
            </div>
          </section>

          {/* Bottom Split Cards: Radial Mix + Project Asset Ranking */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-12">
            <div className="md:col-span-5">
              <ProjectRadialSummaryCard
                timeframeLabel={activeTimeframeOption.label}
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

        {/* Right Rail (4/12) */}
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

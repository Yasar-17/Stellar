import { Link, LinkProps, useParams } from "@tanstack/react-router";
import {
  FlaskConical,
  Database,
  ListChecks,
  AlertTriangle,
  Sparkles,
  FileTerminal,
  ArrowRight,
  ListTree,
  Clock,
  LucideIcon,
} from "lucide-react";
import lowerFirst from "lodash/lowerFirst";
import activityCloudIcon from "@/icons/activity-cloud.svg";
import { formatRelativeDateTime } from "@/lib/date";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";
import useRecentActivity from "@/api/projects/useRecentActivity";
import { ActivityType, RecentActivityItem } from "@/types/recent-activity";

type LinkParams = { workspaceName: string; projectId: string };

type ActivityConfigEntry = {
  label: string | ((item: RecentActivityItem) => string);
  icon: LucideIcon;
  color: string;
  badgeBg: string;
  getLink: (item: RecentActivityItem, params: LinkParams) => LinkProps;
};

const ACTIVITY_CONFIG: Record<ActivityType, ActivityConfigEntry> = {
  [ActivityType.TRACE_DAILY]: {
    label: (item) => `Traces logged ${lowerFirst(formatRelativeDateTime(item.created_at, false))}`,
    icon: ListTree,
    color: "text-chart-teal",
    badgeBg: "bg-teal-500/10",
    getLink: (_item, params) => ({
      to: "/$workspaceName/projects/$projectId/logs",
      params,
      search: { logsType: "traces" },
    }),
  },
  [ActivityType.OPTIMIZATION]: {
    label: "Optimization run created",
    icon: Sparkles,
    color: "text-chart-burgundy",
    badgeBg: "bg-fuchsia-500/10",
    getLink: (item, params) => ({
      to: "/$workspaceName/projects/$projectId/optimizations/$optimizationId",
      params: { ...params, optimizationId: item.id },
    }),
  },
  [ActivityType.EXPERIMENT]: {
    label: "Experiment created",
    icon: FlaskConical,
    color: "text-chart-green",
    badgeBg: "bg-emerald-500/10",
    getLink: (item, params) => ({
      to: "/$workspaceName/projects/$projectId/experiments/$datasetId/compare",
      params: { ...params, datasetId: item.resource_id },
      search: { experiments: [item.id] },
    }),
  },
  [ActivityType.DATASET_VERSION]: {
    label: "Dataset updated",
    icon: Database,
    color: "text-chart-purple",
    badgeBg: "bg-violet-500/10",
    getLink: (item, params) => ({
      to: "/$workspaceName/projects/$projectId/datasets/$datasetId/items",
      params: { ...params, datasetId: item.id },
    }),
  },
  [ActivityType.TEST_SUITE_VERSION]: {
    label: "Test suite updated",
    icon: ListChecks,
    color: "text-chart-purple",
    badgeBg: "bg-violet-500/10",
    getLink: (item, params) => ({
      to: "/$workspaceName/projects/$projectId/test-suites/$suiteId/items",
      params: { ...params, suiteId: item.id },
    }),
  },
  [ActivityType.PROMPT_VERSION]: {
    label: "Prompt created",
    icon: FileTerminal,
    color: "text-chart-blue",
    badgeBg: "bg-sky-500/10",
    getLink: (item, params) => ({
      to: "/$workspaceName/projects/$projectId/prompts/$promptId",
      params: { ...params, promptId: item.id },
    }),
  },
  [ActivityType.ALERT_EVENT]: {
    label: "Alert triggered",
    icon: AlertTriangle,
    color: "text-chart-red",
    badgeBg: "bg-rose-500/10",
    getLink: (item, params) => ({
      to: "/$workspaceName/projects/$projectId/alerts/$alertId",
      params: { ...params, alertId: item.id },
    }),
  },
};

function ActivityItem({ item }: { item: RecentActivityItem }) {
  const { workspaceName, projectId } = useParams({ strict: false }) as {
    workspaceName: string;
    projectId: string;
  };

  const config = ACTIVITY_CONFIG[item.type];
  const Icon = config.icon;

  return (
    <Link
      {...config.getLink(item, { workspaceName, projectId })}
      className="group flex w-full items-center gap-3 rounded-lg border border-transparent px-2.5 py-2 text-left transition-all duration-150 ease-studio hover:border-border hover:bg-surface-2/80"
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-md",
          config.badgeBg,
        )}
      >
        <Icon className={cn("size-3.5", config.color)} />
      </span>
      <span className="comet-body-xs min-w-0 flex-1 truncate">
        <span className="comet-body-xs-accented text-foreground">
          {typeof config.label === "function" ? config.label(item) : config.label}
        </span>
        {item.name && (
          <>
            <span className="text-muted-foreground"> · </span>
            <span className="text-muted-foreground">{item.name}</span>
          </>
        )}
      </span>
      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums group-hover:hidden">
        {formatRelativeDateTime(item.created_at, item.type !== ActivityType.TRACE_DAILY)}
      </span>
      <ArrowRight className="hidden size-3.5 shrink-0 text-primary transition-transform duration-150 group-hover:block group-hover:translate-x-0.5" />
    </Link>
  );
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-10 w-full rounded-lg" />
      ))}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-surface-2/50 px-4 py-10 text-center">
      <img src={activityCloudIcon} alt="" className="mb-3 size-9 opacity-80" />
      <p className="text-sm font-medium text-foreground">No activity yet</p>
      <p className="mt-1 max-w-xs text-xs text-muted-foreground">
        Meaningful events — logged traces, prompt versions, experiments, and alerts — will appear
        here.
      </p>
    </div>
  );
}

export default function RecentActivitySection() {
  const { projectId } = useParams({ strict: false }) as {
    projectId: string;
  };

  const { data, isPending } = useRecentActivity({ projectId });

  const items = data?.content ?? [];

  return (
    <section className="studio-card animate-studio-in studio-stagger-6 flex flex-1 flex-col rounded-xl p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="size-4 text-primary" />
          <h2 className="comet-body-s-accented text-foreground">Recent activity</h2>
        </div>
        {items.length > 0 && (
          <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
            {items.length} event{items.length === 1 ? "" : "s"}
          </span>
        )}
      </div>
      {isPending ? (
        <LoadingSkeleton />
      ) : !items.length ? (
        <EmptyState />
      ) : (
        <div className="flex flex-col gap-0.5">
          {items.slice(0, 8).map((item) => (
            <ActivityItem key={`${item.type}-${item.id}-${item.created_at}`} item={item} />
          ))}
        </div>
      )}
    </section>
  );
}

import React from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Database, FileTerminal, FlaskConical, LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/ui/skeleton";

export type InventoryItem = {
  id: string;
  label: string;
  count?: number;
  icon: LucideIcon;
  iconColorClass: string;
  iconBgClass: string;
  to: string;
  visible?: boolean;
};

type ProjectInventoryStripProps = {
  workspaceName: string;
  projectId: string;
  experimentsCount?: number;
  promptsCount?: number;
  datasetsCount?: number;
  canViewExperiments: boolean;
  canViewPrompts: boolean;
  canViewDatasets: boolean;
  isLoading?: boolean;
};

const ProjectInventoryStrip: React.FC<ProjectInventoryStripProps> = ({
  workspaceName,
  projectId,
  experimentsCount,
  promptsCount,
  datasetsCount,
  canViewExperiments,
  canViewPrompts,
  canViewDatasets,
  isLoading = false,
}) => {
  const items: InventoryItem[] = [
    {
      id: "experiments",
      label: "Experiments",
      count: experimentsCount,
      icon: FlaskConical,
      iconColorClass: "text-emerald-500",
      iconBgClass: "bg-emerald-500/10",
      to: "/$workspaceName/projects/$projectId/experiments",
      visible: canViewExperiments,
    },
    {
      id: "prompts",
      label: "Prompts",
      count: promptsCount,
      icon: FileTerminal,
      iconColorClass: "text-sky-500",
      iconBgClass: "bg-sky-500/10",
      to: "/$workspaceName/projects/$projectId/prompts",
      visible: canViewPrompts,
    },
    {
      id: "datasets",
      label: "Datasets",
      count: datasetsCount,
      icon: Database,
      iconColorClass: "text-violet-500",
      iconBgClass: "bg-violet-500/10",
      to: "/$workspaceName/projects/$projectId/datasets",
      visible: canViewDatasets,
    },
  ].filter((item) => item.visible);

  if (!items.length) return null;

  return (
    <div className="grid grid-cols-3 gap-2.5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.id}
            to={item.to}
            params={{ workspaceName, projectId }}
            className="studio-card animate-studio-in studio-stagger-5 group flex flex-col justify-between rounded-xl p-3.5"
          >
            <div className="flex items-center justify-between">
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-lg",
                  item.iconBgClass,
                )}
              >
                <Icon className={cn("size-3.5", item.iconColorClass)} />
              </span>
              <ArrowRight className="size-3.5 text-muted-foreground opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-primary group-hover:opacity-100" />
            </div>
            <div className="mt-2.5">
              {isLoading ? (
                <Skeleton className="h-6 w-10" />
              ) : (
                <div className="text-lg font-semibold text-foreground tabular-nums">
                  {(item.count ?? 0).toLocaleString()}
                </div>
              )}
              <div className="text-xs text-muted-foreground group-hover:text-foreground">
                {item.label}
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
};

export default ProjectInventoryStrip;

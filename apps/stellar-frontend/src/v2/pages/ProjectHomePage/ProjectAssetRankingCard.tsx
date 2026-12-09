import React, { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Database, FileText, FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dataset, Experiment } from "@/types/datasets";
import { Prompt } from "@/types/prompts";
import { formatCost } from "@/lib/money";

type RankingTab = "datasets" | "experiments" | "prompts";

interface ProjectAssetRankingCardProps {
  workspaceName: string;
  projectId: string;
  datasets: Dataset[];
  experiments: Experiment[];
  prompts: Prompt[];
}

const ProjectAssetRankingCard: React.FC<ProjectAssetRankingCardProps> = ({
  workspaceName,
  projectId,
  datasets,
  experiments,
  prompts,
}) => {
  const [activeTab, setActiveTab] = useState<RankingTab>("datasets");

  return (
    <section className="studio-floating-card animate-studio-in studio-stagger-6 flex h-full flex-col justify-between p-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight text-foreground">Project Assets</h3>
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-border/70 bg-surface-2/80 p-0.5">
            {(
              [
                { id: "datasets", label: "Datasets" },
                { id: "experiments", label: "Experiments" },
                { id: "prompts", label: "Prompts" },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-all duration-150",
                    isActive
                      ? "bg-surface-1 text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          {activeTab === "datasets" && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="pb-2.5 font-medium">Dataset</th>
                  <th className="pb-2.5 font-medium">Kind</th>
                  <th className="pb-2.5 text-right font-medium">Items</th>
                  <th className="pb-2.5 text-right font-medium">Runs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {datasets.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted-foreground">
                      No datasets in this project yet.
                    </td>
                  </tr>
                ) : (
                  datasets.slice(0, 5).map((ds) => (
                    <tr key={ds.id} className="group transition-colors hover:bg-surface-2/50">
                      <td className="py-2.5 pr-3">
                        <Link
                          to="/$workspaceName/projects/$projectId/datasets/$datasetId"
                          params={{ workspaceName, projectId, datasetId: ds.id }}
                          className="flex items-center gap-2 font-medium text-foreground group-hover:text-primary"
                        >
                          <Database className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                          <span className="max-w-[200px] truncate">{ds.name}</span>
                        </Link>
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {ds.type === "evaluation_suite" ? "Suite" : "Dataset"}
                      </td>
                      <td className="py-2.5 text-right font-medium text-foreground tabular-nums">
                        {(ds.dataset_items_count ?? 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-0.5">
                          {(ds.experiment_count ?? 0).toLocaleString()}
                          <ArrowUpRight className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === "experiments" && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="pb-2.5 font-medium">Experiment</th>
                  <th className="pb-2.5 font-medium">Dataset</th>
                  <th className="pb-2.5 text-right font-medium">Traces</th>
                  <th className="pb-2.5 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {experiments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-muted-foreground">
                      No experiments logged in this project yet.
                    </td>
                  </tr>
                ) : (
                  experiments.slice(0, 5).map((exp) => (
                    <tr key={exp.id} className="group transition-colors hover:bg-surface-2/50">
                      <td className="py-2.5 pr-3">
                        <Link
                          to="/$workspaceName/projects/$projectId/experiments"
                          params={{ workspaceName, projectId }}
                          className="flex items-center gap-2 font-medium text-foreground group-hover:text-primary"
                        >
                          <FlaskConical className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                          <span className="max-w-[180px] truncate">{exp.name}</span>
                        </Link>
                      </td>
                      <td className="max-w-[140px] truncate py-2.5 text-muted-foreground">
                        {exp.dataset_name}
                      </td>
                      <td className="py-2.5 text-right font-medium text-foreground tabular-nums">
                        {(exp.trace_count ?? 0).toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right text-muted-foreground tabular-nums">
                        {formatCost(exp.total_estimated_cost, { noValue: "$0.00" })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === "prompts" && (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="pb-2.5 font-medium">Prompt</th>
                  <th className="pb-2.5 font-medium">Structure</th>
                  <th className="pb-2.5 text-right font-medium">Versions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {prompts.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="py-8 text-center text-muted-foreground">
                      No prompts saved in this project yet.
                    </td>
                  </tr>
                ) : (
                  prompts.slice(0, 5).map((prompt) => (
                    <tr key={prompt.id} className="group transition-colors hover:bg-surface-2/50">
                      <td className="py-2.5 pr-3">
                        <Link
                          to="/$workspaceName/projects/$projectId/prompts/$promptId"
                          params={{ workspaceName, projectId, promptId: prompt.id }}
                          className="flex items-center gap-2 font-medium text-foreground group-hover:text-primary"
                        >
                          <FileText className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
                          <span className="max-w-[200px] truncate">{prompt.name}</span>
                        </Link>
                      </td>
                      <td className="py-2.5 text-muted-foreground">
                        {prompt.template_structure || "Text"}
                      </td>
                      <td className="py-2.5 text-right font-medium text-foreground tabular-nums">
                        {prompt.version_count}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
};

export default ProjectAssetRankingCard;

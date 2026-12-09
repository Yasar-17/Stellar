import React, { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUp, Database, FileText, FlaskConical } from "lucide-react";
import { cn } from "@/lib/utils";
import { Experiment } from "@/types/datasets";
import { Dataset } from "@/types/datasets";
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
    <section className="studio-floating-card animate-studio-in studio-stagger-6 flex flex-col justify-between p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold tracking-tight text-foreground">Project Ranking</h3>
        <div className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface-2 p-1">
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
                  "rounded-full px-3 py-1 text-xs font-medium transition-all duration-150",
                  isActive
                    ? "bg-[#0A0C10] text-white shadow-xs dark:bg-primary dark:text-primary-foreground"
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
              <tr className="border-b border-border/60 text-muted-foreground">
                <th className="pb-2.5 font-medium">Dataset</th>
                <th className="pb-2.5 font-medium">Kind</th>
                <th className="pb-2.5 text-right font-medium">Items</th>
                <th className="pb-2.5 text-right font-medium">Experiments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {datasets.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-muted-foreground">
                    No datasets in this project yet.
                  </td>
                </tr>
              ) : (
                datasets.slice(0, 4).map((ds) => (
                  <tr key={ds.id} className="group transition-colors hover:bg-surface-2/60">
                    <td className="py-2.5 pr-3">
                      <Link
                        to="/$workspaceName/projects/$projectId/datasets/$datasetId"
                        params={{ workspaceName, projectId, datasetId: ds.id }}
                        className="flex items-center gap-2.5 font-medium text-foreground group-hover:text-primary"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-500/12 text-violet-600 dark:text-violet-400">
                          <Database className="size-3.5" />
                        </span>
                        <span className="max-w-[190px] truncate">{ds.name}</span>
                      </Link>
                    </td>
                    <td className="py-2.5 text-muted-foreground">
                      {ds.type === "evaluation_suite" ? "Test Suite" : "Dataset"}
                    </td>
                    <td className="py-2.5 text-right font-medium text-foreground tabular-nums">
                      {(ds.dataset_items_count ?? 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                      <span className="inline-flex items-center gap-0.5">
                        {(ds.experiment_count ?? 0).toLocaleString()}
                        <ArrowUp className="size-3" />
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
              <tr className="border-b border-border/60 text-muted-foreground">
                <th className="pb-2.5 font-medium">Experiment</th>
                <th className="pb-2.5 font-medium">Dataset</th>
                <th className="pb-2.5 text-right font-medium">Traces</th>
                <th className="pb-2.5 text-right font-medium">Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {experiments.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-muted-foreground">
                    No experiments logged in this project yet.
                  </td>
                </tr>
              ) : (
                experiments.slice(0, 4).map((exp) => (
                  <tr key={exp.id} className="group transition-colors hover:bg-surface-2/60">
                    <td className="py-2.5 pr-3">
                      <Link
                        to="/$workspaceName/projects/$projectId/experiments"
                        params={{ workspaceName, projectId }}
                        className="flex items-center gap-2.5 font-medium text-foreground group-hover:text-primary"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                          <FlaskConical className="size-3.5" />
                        </span>
                        <span className="max-w-[180px] truncate">{exp.name}</span>
                      </Link>
                    </td>
                    <td className="max-w-[140px] truncate py-2.5 text-muted-foreground">
                      {exp.dataset_name}
                    </td>
                    <td className="py-2.5 text-right font-medium text-foreground tabular-nums">
                      {(exp.trace_count ?? 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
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
              <tr className="border-b border-border/60 text-muted-foreground">
                <th className="pb-2.5 font-medium">Prompt Name</th>
                <th className="pb-2.5 font-medium">Template</th>
                <th className="pb-2.5 text-right font-medium">Versions</th>
                <th className="pb-2.5 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {prompts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-muted-foreground">
                    No prompts saved in this project yet.
                  </td>
                </tr>
              ) : (
                prompts.slice(0, 4).map((prompt) => (
                  <tr key={prompt.id} className="group transition-colors hover:bg-surface-2/60">
                    <td className="py-2.5 pr-3">
                      <Link
                        to="/$workspaceName/projects/$projectId/prompts/$promptId"
                        params={{ workspaceName, projectId, promptId: prompt.id }}
                        className="flex items-center gap-2.5 font-medium text-foreground group-hover:text-primary"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sky-500/12 text-sky-600 dark:text-sky-400">
                          <FileText className="size-3.5" />
                        </span>
                        <span className="max-w-[180px] truncate">{prompt.name}</span>
                      </Link>
                    </td>
                    <td className="py-2.5 text-muted-foreground">
                      {prompt.template_structure || "Text"}
                    </td>
                    <td className="py-2.5 text-right font-medium text-foreground tabular-nums">
                      {prompt.version_count}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                      Active ↑
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};

export default ProjectAssetRankingCard;

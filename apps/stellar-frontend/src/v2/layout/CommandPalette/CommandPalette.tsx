import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Blocks,
  Bot,
  ChartLine,
  CornerDownLeft,
  Database,
  FileTerminal,
  FlaskConical,
  GitBranch,
  House,
  Keyboard,
  LayoutDashboard,
  ListChecks,
  Moon,
  Rows3,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
  UserPen,
  Brain,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/ui/command";
import { useActiveProjectId, useActiveWorkspaceName } from "@/store/AppStore";
import useProjectsList from "@/api/projects/useProjectsList";
import { useThemeOptions } from "@/hooks/useThemeOptions";
import { SYSTEM_THEME_MODE, THEME_MODE } from "@/constants/theme";

const RECENT_STORAGE_KEY = "stellar-command-palette-recent";
const MAX_RECENT_ITEMS = 4;

type PaletteEntry = {
  id: string;
  label: string;
  group: "project-pages" | "projects" | "workspace" | "actions";
  keywords?: string;
  shortcut?: string;
  to?: string;
  params?: Record<string, string>;
  search?: Record<string, unknown>;
  icon: React.ComponentType<{ className?: string }>;
};

type StoredRecentItem = {
  id: string;
  label: string;
  to: string;
  params?: Record<string, string>;
};

type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenShortcuts: () => void;
};

const readRecentItems = (): StoredRecentItem[] => {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT_ITEMS) : [];
  } catch {
    return [];
  }
};

const writeRecentItem = (item: StoredRecentItem) => {
  try {
    const existing = readRecentItems().filter((r) => r.id !== item.id);
    const updated = [item, ...existing].slice(0, MAX_RECENT_ITEMS);
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(updated));
    return updated;
  } catch {
    return [];
  }
};

const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onOpenChange, onOpenShortcuts }) => {
  const navigate = useNavigate();
  const workspaceName = useActiveWorkspaceName();
  const activeProjectId = useActiveProjectId();
  const { theme, handleThemeSelect } = useThemeOptions();
  const [recentItems, setRecentItems] = useState<StoredRecentItem[]>([]);

  useEffect(() => {
    if (open) {
      setRecentItems(readRecentItems());
    }
  }, [open]);

  const { data: projectsData } = useProjectsList(
    {
      workspaceName,
      page: 1,
      size: 25,
    },
    { enabled: open && Boolean(workspaceName) },
  );

  const projectPages = useMemo<PaletteEntry[]>(() => {
    if (!activeProjectId) return [];
    const params = { workspaceName, projectId: activeProjectId };
    return [
      {
        id: "proj-home",
        label: "Project Home",
        group: "project-pages",
        keywords: "overview dashboard kpi pulse",
        to: "/$workspaceName/projects/$projectId/home",
        params,
        icon: House,
      },
      {
        id: "proj-logs",
        label: "Logs & Traces",
        group: "project-pages",
        keywords: "traces spans threads debug",
        to: "/$workspaceName/projects/$projectId/logs",
        params,
        icon: Rows3,
      },
      {
        id: "proj-dashboards",
        label: "Project Dashboards",
        group: "project-pages",
        keywords: "charts metrics analytics",
        to: "/$workspaceName/projects/$projectId/dashboards",
        params,
        icon: ChartLine,
      },
      {
        id: "proj-prompts",
        label: "Prompt Library",
        group: "project-pages",
        keywords: "templates versions",
        to: "/$workspaceName/projects/$projectId/prompts",
        params,
        icon: FileTerminal,
      },
      {
        id: "proj-playground",
        label: "Prompt Playground",
        group: "project-pages",
        keywords: "test llm models variants",
        to: "/$workspaceName/projects/$projectId/playground",
        params,
        icon: Blocks,
      },
      {
        id: "proj-agent-playground",
        label: "Agent Playground",
        group: "project-pages",
        keywords: "sandbox runner workflow",
        to: "/$workspaceName/projects/$projectId/agent-playground",
        params,
        icon: GitBranch,
      },
      {
        id: "proj-optimizations",
        label: "Optimization Runs",
        group: "project-pages",
        keywords: "studio tuning",
        to: "/$workspaceName/projects/$projectId/optimizations",
        params,
        icon: Sparkles,
      },
      {
        id: "proj-datasets",
        label: "Datasets",
        group: "project-pages",
        keywords: "evaluation items",
        to: "/$workspaceName/projects/$projectId/datasets",
        params,
        icon: Database,
      },
      {
        id: "proj-test-suites",
        label: "Test Suites",
        group: "project-pages",
        keywords: "assertions regression",
        to: "/$workspaceName/projects/$projectId/test-suites",
        params,
        icon: ListChecks,
      },
      {
        id: "proj-experiments",
        label: "Experiments",
        group: "project-pages",
        keywords: "compare runs benchmark",
        to: "/$workspaceName/projects/$projectId/experiments",
        params,
        icon: FlaskConical,
      },
      {
        id: "proj-annotation-queues",
        label: "Annotation Queues",
        group: "project-pages",
        keywords: "sme review label",
        to: "/$workspaceName/projects/$projectId/annotation-queues",
        params,
        icon: UserPen,
      },
      {
        id: "proj-online-eval",
        label: "Online Evaluation",
        group: "project-pages",
        keywords: "rules llm judge",
        to: "/$workspaceName/projects/$projectId/online-evaluation",
        params,
        icon: Brain,
      },
      {
        id: "proj-alerts",
        label: "Alerts",
        group: "project-pages",
        keywords: "webhooks notifications",
        to: "/$workspaceName/projects/$projectId/alerts",
        params,
        icon: Bell,
      },
    ];
  }, [activeProjectId, workspaceName]);

  const workspacePages = useMemo<PaletteEntry[]>(
    () => [
      {
        id: "ws-projects",
        label: "All Projects",
        group: "workspace",
        keywords: "workspace list",
        to: "/$workspaceName/projects",
        params: { workspaceName },
        icon: LayoutDashboard,
      },
      {
        id: "ws-dashboards",
        label: "Workspace Dashboards",
        group: "workspace",
        keywords: "global charts",
        to: "/$workspaceName/dashboards",
        params: { workspaceName },
        icon: ChartLine,
      },
      {
        id: "ws-guardrails",
        label: "Guardrails",
        group: "workspace",
        keywords: "safety pii policy",
        to: "/$workspaceName/guardrails",
        params: { workspaceName },
        icon: ShieldCheck,
      },
      {
        id: "ws-config-ai",
        label: "Configuration · AI Providers",
        group: "workspace",
        keywords: "ollama openai anthropic gemini keys",
        to: "/$workspaceName/configuration",
        params: { workspaceName },
        search: { tab: "ai-provider" },
        icon: Settings2,
      },
      {
        id: "ws-config-cost",
        label: "Configuration · Cost Center",
        group: "workspace",
        keywords: "model prices spend billing",
        to: "/$workspaceName/configuration",
        params: { workspaceName },
        search: { tab: "cost-center" },
        icon: Settings2,
      },
    ],
    [workspaceName],
  );

  const navigateTo = useCallback(
    (entry: {
      id: string;
      label: string;
      to?: string;
      params?: Record<string, string>;
      search?: Record<string, unknown>;
    }) => {
      if (!entry.to) return;
      const updated = writeRecentItem({
        id: entry.id,
        label: entry.label,
        to: entry.to,
        params: entry.params,
      });
      setRecentItems(updated);
      onOpenChange(false);
      navigate({
        to: entry.to as string,
        params: entry.params as never,
        search: entry.search as never,
      });
    },
    [navigate, onOpenChange],
  );

  const handleCycleTheme = useCallback(() => {
    const next =
      theme === THEME_MODE.LIGHT
        ? THEME_MODE.DARK
        : theme === THEME_MODE.DARK
          ? SYSTEM_THEME_MODE.SYSTEM
          : THEME_MODE.LIGHT;
    handleThemeSelect(next);
    onOpenChange(false);
  }, [theme, handleThemeSelect, onOpenChange]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="studio-glass max-w-xl gap-0 overflow-hidden rounded-xl border border-border/80 p-0 shadow-2xl [&>button]:hidden">
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <Command className="bg-transparent">
          <div className="relative">
            <CommandInput
              placeholder="Jump to a project, page, or action..."
              className="h-12 pr-14 text-sm"
            />
            <kbd className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              ESC
            </kbd>
          </div>

          <CommandList className="max-h-[380px] p-1.5">
            <CommandEmpty className="py-10 text-center text-xs text-muted-foreground">
              No matching pages, projects, or commands found.
            </CommandEmpty>

            {recentItems.length > 0 && (
              <>
                <CommandGroup heading="Recent">
                  {recentItems.map((recent) => (
                    <CommandItem
                      key={`recent-${recent.id}`}
                      value={`recent ${recent.label}`}
                      onSelect={() => navigateTo(recent)}
                      className="rounded-lg px-2.5 py-2"
                    >
                      <CornerDownLeft className="size-3.5 text-muted-foreground" />
                      <span className="truncate">{recent.label}</span>
                      <CommandShortcut>Recent</CommandShortcut>
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator className="my-1" />
              </>
            )}

            {projectPages.length > 0 && (
              <>
                <CommandGroup heading="Active Project">
                  {projectPages.map((item) => {
                    const Icon = item.icon;
                    return (
                      <CommandItem
                        key={item.id}
                        value={`${item.label} ${item.keywords ?? ""}`}
                        onSelect={() => navigateTo(item)}
                        className="rounded-lg px-2.5 py-2"
                      >
                        <Icon className="size-4 text-primary/80" />
                        <span>{item.label}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
                <CommandSeparator className="my-1" />
              </>
            )}

            {(projectsData?.content?.length ?? 0) > 0 && (
              <>
                <CommandGroup heading="Projects">
                  {projectsData!.content.map((project) => (
                    <CommandItem
                      key={project.id}
                      value={`project ${project.name}`}
                      onSelect={() =>
                        navigateTo({
                          id: `project-${project.id}`,
                          label: `Project · ${project.name}`,
                          to: "/$workspaceName/projects/$projectId/home",
                          params: { workspaceName, projectId: project.id },
                        })
                      }
                      className="rounded-lg px-2.5 py-2"
                    >
                      <Bot className="size-4 text-emerald-500" />
                      <span className="truncate">{project.name}</span>
                      {project.id === activeProjectId && <CommandShortcut>Current</CommandShortcut>}
                    </CommandItem>
                  ))}
                </CommandGroup>
                <CommandSeparator className="my-1" />
              </>
            )}

            <CommandGroup heading="Workspace">
              {workspacePages.map((item) => {
                const Icon = item.icon;
                return (
                  <CommandItem
                    key={item.id}
                    value={`${item.label} ${item.keywords ?? ""}`}
                    onSelect={() => navigateTo(item)}
                    className="rounded-lg px-2.5 py-2"
                  >
                    <Icon className="size-4 text-muted-foreground" />
                    <span>{item.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>

            <CommandSeparator className="my-1" />

            <CommandGroup heading="Quick Actions">
              <CommandItem
                value="toggle theme dark light system appearance"
                onSelect={handleCycleTheme}
                className="rounded-lg px-2.5 py-2"
              >
                {theme === THEME_MODE.DARK ? (
                  <Sun className="size-4 text-amber-500" />
                ) : (
                  <Moon className="size-4 text-indigo-400" />
                )}
                <span>Cycle Theme (Current: {theme})</span>
                <CommandShortcut>Theme</CommandShortcut>
              </CommandItem>
              <CommandItem
                value="keyboard shortcuts help hotkeys"
                onSelect={() => {
                  onOpenChange(false);
                  onOpenShortcuts();
                }}
                className="rounded-lg px-2.5 py-2"
              >
                <Keyboard className="size-4 text-muted-foreground" />
                <span>Keyboard Shortcuts</span>
                <CommandShortcut>?</CommandShortcut>
              </CommandItem>
            </CommandGroup>
          </CommandList>

          <div className="flex items-center justify-between border-t border-border/80 bg-surface-2/60 px-3 py-2 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-surface-1 px-1 py-0.5 text-[10px]">
                  ↑↓
                </kbd>
                Navigate
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="rounded border border-border bg-surface-1 px-1 py-0.5 text-[10px]">
                  ↵
                </kbd>
                Open
              </span>
            </div>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-border bg-surface-1 px-1 py-0.5 text-[10px]">
                ⌘K
              </kbd>
              Toggle
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
};

export default CommandPalette;

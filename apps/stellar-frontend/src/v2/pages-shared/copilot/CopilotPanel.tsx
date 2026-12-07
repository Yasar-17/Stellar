import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Filter as FilterIcon,
  FlaskConical,
  Maximize2,
  MessageSquare,
  PanelRightClose,
  Send,
  Settings,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";

import OllieOwl from "@/icons/ollie-owl.svg?react";
import useAppStore, { useActiveProjectId, useAssistantSidebarWidth } from "@/store/AppStore";
import {
  ASSISTANT_SIDEBAR_COLLAPSED_WIDTH,
  ASSISTANT_SIDEBAR_DEFAULT_WIDTH,
  getStoredAssistantSidebarWidth,
  setAssistantSidebarOpen,
} from "@/constants/assistantSidebar";
import {
  CopilotChatMessage,
  CopilotMode,
  CopilotTargetContext,
  useCopilotStore,
} from "@/store/CopilotStore";
import useCopilotStatus from "@/api/copilot/useCopilotStatus";
import {
  sendCopilotChatNonStreaming,
  streamCopilotChat,
  toTraceFilters,
} from "@/api/copilot/useCopilotChat";
import { CONFIGURATION_TABS } from "@/v2/constants/configuration";
import { LOGS_TYPE } from "@/constants/traces";
import { BridgeSurface } from "@/types/assistant-sidebar";
import { Filter } from "@/types/filters";
import { MarkdownPreview } from "@/shared/MarkdownPreview/MarkdownPreview";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";
import { useToast } from "@/ui/use-toast";

interface CopilotPanelProps {
  surface?: BridgeSurface;
  onWidthChange: (width: number) => void;
}

const MODE_OPTIONS: Array<{
  id: CopilotMode;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
}> = [
  {
    id: "chat",
    label: "Chat",
    icon: MessageSquare,
    placeholder: "Ask Ollie about traces, latency spikes, or prompts...",
  },
  {
    id: "rca",
    label: "Root Cause",
    icon: AlertTriangle,
    placeholder: "Describe the failure or paste a trace symptom...",
  },
  {
    id: "nl_filter",
    label: "NL → Filter",
    icon: FilterIcon,
    placeholder: 'e.g. "Show failed traces slower than 3s costing > $0.05"',
  },
  {
    id: "generate_tests",
    label: "Gen Tests",
    icon: FlaskConical,
    placeholder: "Describe a failure pattern or prompt to synthesize tests...",
  },
];

const QUICK_CHIPS: Array<{
  label: string;
  mode: CopilotMode;
  prompt: string;
}> = [
  {
    label: "Explain recent failures",
    mode: "rca",
    prompt:
      "Inspect my recent project traces or active trace context and explain any failures, latency bottlenecks, and concrete fixes.",
  },
  {
    label: "Slow traces > 3s",
    mode: "nl_filter",
    prompt: "Find traces with duration greater than 3 seconds",
  },
  {
    label: "Failed traces",
    mode: "nl_filter",
    prompt: "Show all traces with errors",
  },
  {
    label: "Generate edge-case tests",
    mode: "generate_tests",
    prompt:
      "Generate 5 challenging edge-case evaluation inputs targeting hallucinations, empty inputs, and boundary conditions.",
  },
];

const makeMsgId = () => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const CopilotPanel: React.FC<CopilotPanelProps> = ({ surface = "sidebar", onWidthChange }) => {
  const workspaceName = useAppStore((s) => s.activeWorkspaceName);
  const activeProjectId = useActiveProjectId();
  const sidebarWidth = useAssistantSidebarWidth();
  const navigate = useNavigate();
  const { toast } = useToast();

  const {
    mode,
    selectedModel,
    messages,
    activeTarget,
    pendingRequest,
    setMode,
    setSelectedModel,
    addMessage,
    updateMessage,
    clearMessages,
    setActiveTarget,
    clearPendingRequest,
  } = useCopilotStore();

  const { data: status, isPending: isStatusLoading } = useCopilotStatus(workspaceName);

  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const handledPendingRef = useRef<string | null>(null);

  const isSidebar = surface === "sidebar";
  const isCollapsed = isSidebar && sidebarWidth <= ASSISTANT_SIDEBAR_COLLAPSED_WIDTH + 6;

  const effectiveModel = useMemo(() => {
    if (selectedModel && status?.available_models?.some((m) => m.model === selectedModel)) {
      return selectedModel;
    }
    return status?.default_model || status?.available_models?.[0]?.model || "";
  }, [selectedModel, status]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  const handleCollapse = useCallback(() => {
    setAssistantSidebarOpen(false);
    onWidthChange(ASSISTANT_SIDEBAR_COLLAPSED_WIDTH);
  }, [onWidthChange]);

  const handleExpand = useCallback(() => {
    setAssistantSidebarOpen(true);
    const stored = getStoredAssistantSidebarWidth();
    onWidthChange(stored >= 280 ? stored : ASSISTANT_SIDEBAR_DEFAULT_WIDTH);
  }, [onWidthChange]);

  const handleResizeStart = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!isSidebar) return;
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = sidebarWidth;

      const onMouseMove = (moveEvent: MouseEvent) => {
        const delta = startX - moveEvent.clientX;
        const clamped = Math.max(320, Math.min(680, startWidth + delta));
        try {
          localStorage.setItem("assistant-sidebar-width", String(clamped));
        } catch {
          // ignore storage failure
        }
        onWidthChange(clamped);
      };

      const onMouseUp = () => {
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
      };

      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    },
    [isSidebar, sidebarWidth, onWidthChange],
  );

  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsSending(false);
  }, []);

  const executePrompt = useCallback(
    async (
      promptText: string,
      runMode: CopilotMode,
      targetOverride?: CopilotTargetContext | null,
    ) => {
      const trimmed = promptText.trim();
      if (!trimmed || isSending) return;

      const target = targetOverride ?? activeTarget;
      const historyForApi = [
        ...messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: "user" as const, content: trimmed },
      ];

      const userMsgId = makeMsgId();
      const assistantMsgId = makeMsgId();

      addMessage({
        id: userMsgId,
        role: "user",
        content: trimmed,
        mode: runMode,
        createdAt: Date.now(),
      });

      addMessage({
        id: assistantMsgId,
        role: "assistant",
        content: "",
        mode: runMode,
        model: effectiveModel || undefined,
        createdAt: Date.now(),
        isStreaming: true,
      });

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setIsSending(true);

      const requestPayload = {
        project_id: target?.projectId || activeProjectId,
        mode: runMode,
        model: effectiveModel || undefined,
        trace_id:
          target?.traceId ?? (target?.kind?.startsWith("trace") ? target.entityId : undefined),
        span_id: target?.spanId ?? (target?.kind?.startsWith("span") ? target.entityId : undefined),
        context: target?.payload ?? undefined,
        messages: historyForApi,
      };

      try {
        if (runMode === "chat") {
          const result = await streamCopilotChat({
            payload: { ...requestPayload, stream: true },
            workspaceName,
            signal: controller.signal,
            onChunk: (accumulated) => {
              updateMessage(assistantMsgId, {
                content: accumulated,
                isStreaming: true,
              });
            },
          });

          updateMessage(assistantMsgId, {
            content:
              result.answer || "Completed without text output. Check provider logs if unexpected.",
            model: result.model || effectiveModel || undefined,
            provider: result.provider,
            isStreaming: false,
          });
        } else {
          const result = await sendCopilotChatNonStreaming(
            { ...requestPayload, stream: false },
            controller.signal,
          );
          updateMessage(assistantMsgId, {
            content: result.answer,
            mode: result.mode ?? runMode,
            model: result.model || effectiveModel || undefined,
            provider: result.provider,
            filters: toTraceFilters(result.filters),
            affectedSpanId: result.affected_span_id,
            suggestedFix: result.suggested_fix,
            testCases: result.test_cases,
            isStreaming: false,
          });
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") {
          updateMessage(assistantMsgId, {
            isStreaming: false,
            content:
              useCopilotStore.getState().messages.find((m) => m.id === assistantMsgId)?.content ||
              "*Stopped by user.*",
          });
        } else {
          const errorMessage =
            (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
            (err as Error)?.message ||
            "Failed to reach Ollie Copilot.";
          updateMessage(assistantMsgId, {
            isStreaming: false,
            error: errorMessage,
            content: errorMessage,
          });
        }
      } finally {
        abortControllerRef.current = null;
        setIsSending(false);
      }
    },
    [
      isSending,
      activeTarget,
      messages,
      addMessage,
      effectiveModel,
      activeProjectId,
      workspaceName,
      updateMessage,
    ],
  );

  useEffect(() => {
    if (!pendingRequest) return;
    if (handledPendingRef.current === pendingRequest.id) return;
    if (isSending) return;

    handledPendingRef.current = pendingRequest.id;
    const req = pendingRequest;
    clearPendingRequest(req.id);
    if (isCollapsed) {
      handleExpand();
    }
    void executePrompt(req.prompt, req.mode, req.target);
  }, [pendingRequest, isSending, clearPendingRequest, isCollapsed, handleExpand, executePrompt]);

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!draft.trim() || isSending) return;
    const text = draft;
    setDraft("");
    void executePrompt(text, mode);
  };

  const handleApplyFilters = (filters: Filter[]) => {
    if (!activeProjectId) {
      toast({
        title: "No active project selected",
        description: "Open a project first to apply trace filters.",
        variant: "destructive",
      });
      return;
    }
    navigate({
      to: "/$workspaceName/projects/$projectId/logs",
      params: { workspaceName, projectId: activeProjectId },
      search: {
        logsType: LOGS_TYPE.traces,
        traces_filters: filters,
      },
    });
    toast({
      title: "Filters applied in Logs",
      description: `Loaded ${filters.length} AI-generated trace filter${filters.length === 1 ? "" : "s"}.`,
    });
  };

  const handleCopyJson = async (id: string, data: unknown) => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const handleOpenAiProviders = () => {
    navigate({
      to: "/$workspaceName/configuration",
      params: { workspaceName },
      search: { tab: CONFIGURATION_TABS.AI_PROVIDER },
    });
  };

  const handleOpenFullPage = () => {
    if (!activeProjectId) return;
    navigate({
      to: "/$workspaceName/projects/$projectId/ollie",
      params: { workspaceName, projectId: activeProjectId },
    });
  };

  if (isCollapsed) {
    return (
      <aside className="flex h-full w-full flex-col items-center border-l border-border bg-surface-1 py-2.5">
        <button
          type="button"
          onClick={handleExpand}
          title="Open Ollie Copilot"
          className="flex size-7 items-center justify-center rounded-md border border-border/80 bg-background text-primary shadow-sm transition-all hover:border-primary/50 hover:bg-primary/10"
        >
          <OllieOwl className="size-4" />
        </button>
      </aside>
    );
  }

  const activeModeConfig = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0];

  return (
    <aside
      className={cn(
        "relative flex h-full w-full flex-col bg-background",
        isSidebar && "border-l border-border",
      )}
    >
      {isSidebar && (
        <div
          role="separator"
          aria-orientation="vertical"
          onMouseDown={handleResizeStart}
          className="absolute bottom-0 left-0 top-0 z-20 w-1 cursor-ew-resize transition-colors hover:bg-primary/40"
        />
      )}

      {/* Header */}
      <div className="studio-glass flex shrink-0 items-center justify-between gap-2 border-b border-border px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary shadow-sm">
            <OllieOwl className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-foreground">Ollie Copilot</span>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                Self-Hosted
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <Button
              type="button"
              variant="minimal"
              size="icon-2xs"
              title="Clear conversation"
              onClick={clearMessages}
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
          {isSidebar && activeProjectId && (
            <Button
              type="button"
              variant="minimal"
              size="icon-2xs"
              title="Open full-page Copilot"
              onClick={handleOpenFullPage}
            >
              <Maximize2 className="size-3.5" />
            </Button>
          )}
          {isSidebar && (
            <Button
              type="button"
              variant="minimal"
              size="icon-2xs"
              title="Collapse Copilot sidebar"
              onClick={handleCollapse}
            >
              <PanelRightClose className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Mode Switcher + Model Selector */}
      <div className="shrink-0 space-y-2 border-b border-border/70 bg-surface-1/50 px-3.5 py-2">
        <div className="grid grid-cols-4 gap-1 rounded-lg border border-border/70 bg-muted/40 p-0.5">
          {MODE_OPTIONS.map((option) => {
            const Icon = option.icon;
            const active = mode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setMode(option.id)}
                className={cn(
                  "flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-medium transition-all",
                  active
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-slate hover:text-foreground",
                )}
              >
                <Icon className="size-3 shrink-0" />
                <span className="truncate">{option.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <Bot className="size-3.5 shrink-0 text-muted-slate" />
            {status?.available_models?.length ? (
              <select
                aria-label="Copilot LLM Model"
                className="h-7 w-full truncate rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:border-primary"
                value={effectiveModel}
                onChange={(e) => setSelectedModel(e.target.value)}
              >
                {status.available_models.map((opt) => (
                  <option key={opt.model} value={opt.model}>
                    {opt.provider.toUpperCase()} · {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate text-[11px] text-muted-slate">
                {isStatusLoading
                  ? "Checking configured providers..."
                  : "No LLM provider configured"}
              </span>
            )}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="2xs"
            onClick={handleOpenAiProviders}
            title="Configure Ollama, OpenAI, Anthropic, or Gemini"
          >
            <Settings className="size-3" />
          </Button>
        </div>

        {activeTarget && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-primary/25 bg-primary/[0.06] px-2.5 py-1 text-[11px]">
            <span className="truncate font-medium text-foreground">
              Context:{" "}
              <span className="font-mono text-primary">
                {activeTarget.kind} · {activeTarget.entityId.slice(0, 8)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setActiveTarget(null)}
              className="text-muted-slate hover:text-foreground"
              aria-label="Clear focused trace context"
            >
              <X className="size-3" />
            </button>
          </div>
        )}
      </div>

      {/* Chat Messages Area */}
      <div
        className={cn(
          "flex-1 space-y-3 overflow-y-auto px-3.5 py-3",
          surface === "page" && "mx-auto w-full max-w-4xl px-6 py-5",
        )}
      >
        {!isStatusLoading && status && !status.has_configured_provider && (
          <div className="studio-card border-amber-500/30 bg-amber-500/[0.06] p-3.5 text-xs animate-studio-in">
            <div className="flex items-start gap-2.5">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-500" />
              <div className="space-y-2">
                <div className="font-medium text-foreground">
                  Connect a local Ollama or Cloud LLM provider
                </div>
                <p className="leading-relaxed text-muted-slate">
                  Ollie runs privately against the provider configured in your workspace. Add Ollama
                  (recommended for local use) or an API key to start chatting, debugging failures,
                  and building NL filters.
                </p>
                <Button type="button" size="2xs" variant="outline" onClick={handleOpenAiProviders}>
                  <Settings className="mr-1.5 size-3" />
                  Configure AI Providers
                </Button>
              </div>
            </div>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex h-full flex-col justify-center py-6">
            <div className="mx-auto max-w-sm text-center">
              <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-primary shadow-sm">
                <OllieOwl className="size-5" />
              </div>
              <h3 className="text-sm font-semibold text-foreground">
                Ask Ollie anything about your traces
              </h3>
              <p className="mt-1 text-xs text-muted-slate">
                Analyze errors, convert plain English into Logs filters, or generate adversarial
                test cases using your workspace LLM.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  onClick={() => {
                    setMode(chip.mode);
                    void executePrompt(chip.prompt, chip.mode);
                  }}
                  className="studio-card flex items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-all hover:border-primary/40 hover:bg-primary/[0.04]"
                >
                  <span className="font-medium text-foreground">{chip.label}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-muted-slate">
                    {chip.mode}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg: CopilotChatMessage) => (
            <div
              key={msg.id}
              className={cn(
                "flex flex-col gap-1.5 animate-studio-in",
                msg.role === "user" ? "items-end" : "items-start",
              )}
            >
              <div
                className={cn(
                  "max-w-[95%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed",
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "studio-card w-full border-border/80 bg-card text-foreground",
                  msg.error && "border-rose-500/40 bg-rose-500/[0.06]",
                )}
              >
                {msg.role === "user" ? (
                  <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                ) : (
                  <div className="space-y-2.5">
                    {msg.isStreaming && !msg.content ? (
                      <div className="flex items-center gap-2 text-muted-slate">
                        <span className="size-1.5 animate-ping rounded-full bg-primary" />
                        <span>Thinking...</span>
                      </div>
                    ) : (
                      <div className="prose prose-xs dark:prose-invert max-w-none break-words">
                        <MarkdownPreview>{msg.content}</MarkdownPreview>
                      </div>
                    )}

                    {msg.suggestedFix && (
                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs">
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          Recommended Fix
                        </div>
                        <p className="text-foreground">{msg.suggestedFix}</p>
                      </div>
                    )}

                    {msg.filters && msg.filters.length > 0 && (
                      <div className="rounded-lg border border-primary/25 bg-primary/[0.05] p-2.5">
                        <div className="mb-1.5 flex flex-wrap gap-1.5">
                          {msg.filters.map((f) => (
                            <span
                              key={f.id}
                              className="rounded border border-primary/30 bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground"
                            >
                              {f.field} {f.operator} {f.value !== "" ? f.value : ""}
                            </span>
                          ))}
                        </div>
                        <Button
                          type="button"
                          size="2xs"
                          onClick={() => handleApplyFilters(msg.filters!)}
                        >
                          <FilterIcon className="mr-1.5 size-3" />
                          Apply {msg.filters.length} filter
                          {msg.filters.length === 1 ? "" : "s"} in Logs
                        </Button>
                      </div>
                    )}

                    {msg.testCases && msg.testCases.length > 0 && (
                      <div className="rounded-lg border border-border bg-background/80 p-2.5">
                        <div className="mb-1.5 flex items-center justify-between">
                          <span className="text-[11px] font-medium text-foreground">
                            Generated {msg.testCases.length} test cases
                          </span>
                          <Button
                            type="button"
                            size="2xs"
                            variant="outline"
                            onClick={() => void handleCopyJson(msg.id, msg.testCases)}
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="mr-1 size-3 text-emerald-500" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="mr-1 size-3" />
                                Copy JSON
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    )}

                    {msg.model && !msg.isStreaming && (
                      <div className="text-[10px] text-light-slate">Model: {msg.model}</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Composer Footer */}
      <form
        onSubmit={handleSubmit}
        className={cn(
          "shrink-0 border-t border-border bg-surface-1/70 p-3",
          surface === "page" && "mx-auto w-full max-w-4xl px-6",
        )}
      >
        <div className="flex items-end gap-2 rounded-xl border border-border bg-background p-2 focus-within:border-primary/60">
          <textarea
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={activeModeConfig.placeholder}
            className="max-h-32 flex-1 resize-none bg-transparent text-xs text-foreground outline-none placeholder:text-muted-slate"
          />
          {isSending ? (
            <Button
              type="button"
              size="icon-sm"
              variant="destructive"
              onClick={handleStop}
              title="Stop streaming"
            >
              <Square className="size-3.5" />
            </Button>
          ) : (
            <Button
              type="submit"
              size="icon-sm"
              disabled={!draft.trim()}
              title="Send message (Enter)"
            >
              <Send className="size-3.5" />
            </Button>
          )}
        </div>
      </form>
    </aside>
  );
};

export default CopilotPanel;

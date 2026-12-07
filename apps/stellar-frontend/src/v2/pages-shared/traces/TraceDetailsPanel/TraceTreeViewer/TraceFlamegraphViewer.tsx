import React, { useMemo, useState } from "react";
import { Clock, Coins, RotateCcw, ZoomIn } from "lucide-react";
import { Span, Trace } from "@/types/traces";
import { TRACE_TYPE_FOR_TREE } from "@/constants/traces";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/date";
import { formatCost } from "@/lib/money";
import { Button } from "@/ui/button";

type FlameMode = "duration" | "cost";

type TraceFlamegraphViewerProps = {
  traceId: string;
  trace?: Trace;
  spans: Span[];
  rowId: string;
  onSelectRow: (id: string) => void;
};

type FlameNode = {
  id: string;
  name: string;
  type: string;
  depth: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  cost: number;
  hasError: boolean;
  children: FlameNode[];
};

const SPAN_BAR_COLORS: Record<string, string> = {
  trace: "bg-violet-500/80 border-violet-400/60",
  llm: "bg-sky-500/80 border-sky-400/60",
  tool: "bg-fuchsia-500/80 border-fuchsia-400/60",
  general: "bg-emerald-500/80 border-emerald-400/60",
  guardrail: "bg-amber-500/80 border-amber-400/60",
};

const parseTimeMs = (iso?: string): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
};

const flattenVisibleNodes = (
  node: FlameNode,
  depth = 0,
  out: Array<FlameNode & { viewDepth: number }> = [],
) => {
  out.push({ ...node, viewDepth: depth });
  node.children.forEach((child) => flattenVisibleNodes(child, depth + 1, out));
  return out;
};

const findSubtree = (root: FlameNode, id: string): FlameNode | null => {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findSubtree(child, id);
    if (found) return found;
  }
  return null;
};

const TraceFlamegraphViewer: React.FC<TraceFlamegraphViewerProps> = ({
  traceId,
  trace,
  spans,
  rowId,
  onSelectRow,
}) => {
  const [mode, setMode] = useState<FlameMode>("duration");
  const [zoomRootId, setZoomRootId] = useState<string | null>(null);

  const rootTree = useMemo<FlameNode | null>(() => {
    const traceStart =
      parseTimeMs(trace?.start_time) ??
      spans.reduce<number>((acc, s) => {
        const ms = parseTimeMs(s.start_time);
        return ms !== null && ms < acc ? ms : acc;
      }, Number.MAX_SAFE_INTEGER);

    if (traceStart === Number.MAX_SAFE_INTEGER && !trace) return null;

    const nodeMap = new Map<string, FlameNode>();

    spans.forEach((s) => {
      const sStart = parseTimeMs(s.start_time) ?? traceStart;
      const sDuration =
        typeof s.duration === "number" && s.duration >= 0
          ? s.duration
          : Math.max(0, (parseTimeMs(s.end_time) ?? sStart) - sStart);
      const sEnd = parseTimeMs(s.end_time) ?? sStart + sDuration;

      nodeMap.set(s.id, {
        id: s.id,
        name: s.name || s.type || "Span",
        type: s.type || "general",
        depth: 1,
        startMs: sStart,
        endMs: Math.max(sStart, sEnd),
        durationMs: Math.max(1, sDuration),
        cost: s.total_estimated_cost ?? 0,
        hasError: Boolean(s.error_info),
        children: [],
      });
    });

    const rootDuration =
      typeof trace?.duration === "number" && trace.duration >= 0
        ? trace.duration
        : Math.max(1, ...Array.from(nodeMap.values()).map((n) => n.endMs - traceStart));

    const rootNode: FlameNode = {
      id: traceId,
      name: trace?.name || "Trace",
      type: TRACE_TYPE_FOR_TREE,
      depth: 0,
      startMs: traceStart,
      endMs: traceStart + rootDuration,
      durationMs: Math.max(1, rootDuration),
      cost: trace?.total_estimated_cost ?? 0,
      hasError: Boolean(trace?.error_info),
      children: [],
    };

    spans.forEach((s) => {
      const node = nodeMap.get(s.id)!;
      const parent = s.parent_span_id ? nodeMap.get(s.parent_span_id) : null;
      if (parent) {
        parent.children.push(node);
      } else {
        rootNode.children.push(node);
      }
    });

    const sortChildren = (n: FlameNode) => {
      n.children.sort((a, b) => a.startMs - b.startMs);
      n.children.forEach(sortChildren);
    };
    sortChildren(rootNode);

    return rootNode;
  }, [traceId, trace, spans]);

  const activeRoot = useMemo(() => {
    if (!rootTree) return null;
    if (!zoomRootId) return rootTree;
    return findSubtree(rootTree, zoomRootId) ?? rootTree;
  }, [rootTree, zoomRootId]);

  const flatRows = useMemo(() => (activeRoot ? flattenVisibleNodes(activeRoot) : []), [activeRoot]);

  const totalMetric = useMemo(() => {
    if (!activeRoot) return 1;
    if (mode === "duration") {
      return Math.max(1, activeRoot.endMs - activeRoot.startMs);
    }
    const costSum =
      activeRoot.cost > 0 ? activeRoot.cost : flatRows.reduce((acc, r) => acc + r.cost, 0);
    return costSum > 0 ? costSum : 1;
  }, [activeRoot, mode, flatRows]);

  if (!activeRoot || flatRows.length === 0) {
    return (
      <div className="flex size-full items-center justify-center p-6 text-xs text-muted-foreground">
        No span timing data available for flamegraph.
      </div>
    );
  }

  return (
    <div className="flex size-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-surface-2/50 px-3 py-2">
        <div className="flex items-center gap-1.5">
          {zoomRootId && zoomRootId !== traceId ? (
            <Button
              type="button"
              variant="outline"
              size="2xs"
              onClick={() => setZoomRootId(null)}
              className="gap-1 bg-surface-1"
            >
              <RotateCcw className="size-3" />
              Reset zoom ({activeRoot.name})
            </Button>
          ) : (
            <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
              {flatRows.length} node{flatRows.length === 1 ? "" : "s"} · Click to inspect,
              double-click to zoom
            </span>
          )}
        </div>

        <div className="inline-flex rounded-md border border-border bg-surface-1 p-0.5">
          <button
            type="button"
            onClick={() => setMode("duration")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
              mode === "duration"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Clock className="size-3" />
            Duration
          </button>
          <button
            type="button"
            onClick={() => setMode("cost")}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
              mode === "cost"
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Coins className="size-3" />
            Cost Share
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-1.5 overflow-auto p-3">
        {flatRows.map((node) => {
          const isSelected = node.id === rowId;
          const barClass = SPAN_BAR_COLORS[node.type] ?? SPAN_BAR_COLORS.general;

          const leftPct =
            mode === "duration"
              ? Math.max(0, Math.min(98, ((node.startMs - activeRoot.startMs) / totalMetric) * 100))
              : 0;

          const rawWidthPct =
            mode === "duration"
              ? (node.durationMs / totalMetric) * 100
              : (node.cost / totalMetric) * 100;

          const widthPct =
            mode === "cost" && node.cost <= 0
              ? 0
              : Math.max(1.5, Math.min(100 - leftPct, rawWidthPct));

          const metricLabel =
            mode === "duration"
              ? `${formatDuration(node.durationMs)} (${Math.round(
                  (node.durationMs / totalMetric) * 100,
                )}%)`
              : `${formatCost(node.cost, { noValue: "$0", precision: 4 })} (${Math.round(
                  (node.cost / totalMetric) * 100,
                )}%)`;

          return (
            <div
              key={node.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectRow(node.id)}
              onDoubleClick={() => setZoomRootId(node.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectRow(node.id);
                }
              }}
              className={cn(
                "group rounded-lg border px-2.5 py-1.5 transition-all duration-150 ease-studio",
                isSelected
                  ? "border-primary/60 bg-primary/10 shadow-sm"
                  : "border-border/60 bg-surface-1 hover:border-primary/30 hover:bg-surface-2/70",
                node.hasError && "border-rose-500/50",
              )}
              style={{ marginLeft: Math.min(node.viewDepth * 10, 60) }}
            >
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="rounded bg-surface-2 px-1 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                    {node.type}
                  </span>
                  <span className="truncate font-medium text-foreground">{node.name}</span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {metricLabel}
                  </span>
                  {node.children.length > 0 && node.id !== zoomRootId && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoomRootId(node.id);
                      }}
                      title="Zoom into subtree"
                      className="rounded p-0.5 text-muted-foreground opacity-0 transition-opacity hover:bg-surface-2 hover:text-foreground group-hover:opacity-100"
                    >
                      <ZoomIn className="size-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="relative h-2 w-full overflow-hidden rounded-full bg-surface-2">
                <div
                  className={cn(
                    "absolute inset-y-0 rounded-full border transition-all duration-200",
                    barClass,
                    node.hasError && "ring-1 ring-rose-500",
                  )}
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TraceFlamegraphViewer;

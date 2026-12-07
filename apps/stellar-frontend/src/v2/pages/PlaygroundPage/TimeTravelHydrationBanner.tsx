import React, { useState } from "react";
import { ChevronDown, ChevronUp, Clock, Coins, History, X } from "lucide-react";

import { useHydratedTraceSource, useSetHydratedTraceSource } from "@/store/PlaygroundStore";
import { Button } from "@/ui/button";
import { formatDuration } from "@/lib/date";
import { formatCost } from "@/lib/money";

const TimeTravelHydrationBanner: React.FC = () => {
  const source = useHydratedTraceSource();
  const setHydratedTraceSource = useSetHydratedTraceSource();
  const [showOriginalOutput, setShowOriginalOutput] = useState(false);

  if (!source) {
    return null;
  }

  const shortTraceId = source.traceId ? source.traceId.slice(0, 8) : undefined;
  const shortSpanId = source.spanId ? source.spanId.slice(0, 8) : undefined;

  return (
    <div className="mx-6 mt-3 rounded-lg border border-primary/25 bg-primary/[0.04] px-3.5 py-2.5 animate-studio-in">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">
            <History className="size-3.5" />
            Time-travel trace
          </span>
          {source.spanName && (
            <span className="font-medium text-foreground">{source.spanName}</span>
          )}
          {shortTraceId && (
            <span className="rounded border border-border/70 bg-background/80 px-1.5 py-0.5 font-mono text-[11px] text-muted-slate">
              trace:{shortTraceId}
              {shortSpanId ? ` · span:${shortSpanId}` : ""}
            </span>
          )}
          {source.model && (
            <span className="rounded border border-border/70 bg-background/80 px-1.5 py-0.5 text-[11px] text-muted-slate">
              {source.model}
            </span>
          )}
          {source.durationMs != null && (
            <span className="inline-flex items-center gap-1 text-muted-slate tabular-nums">
              <Clock className="size-3" />
              {formatDuration(source.durationMs)}
            </span>
          )}
          {source.totalCost != null && source.totalCost > 0 && (
            <span className="inline-flex items-center gap-1 text-muted-slate tabular-nums">
              <Coins className="size-3" />
              {formatCost(source.totalCost)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {source.originalOutput && (
            <Button
              type="button"
              variant="outline"
              size="2xs"
              onClick={() => setShowOriginalOutput((prev) => !prev)}
            >
              {showOriginalOutput ? (
                <>
                  <ChevronUp className="mr-1 size-3" />
                  Hide original output
                </>
              ) : (
                <>
                  <ChevronDown className="mr-1 size-3" />
                  Compare original output
                </>
              )}
            </Button>
          )}
          <Button
            type="button"
            variant="minimal"
            size="icon-2xs"
            aria-label="Dismiss trace context"
            onClick={() => setHydratedTraceSource(null)}
          >
            <X className="size-3.5" />
          </Button>
        </div>
      </div>

      {showOriginalOutput && source.originalOutput && (
        <div className="mt-2.5 max-h-40 overflow-auto rounded-md border border-border/70 bg-background/90 p-2.5">
          <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-light-slate">
            Original logged trace output
          </div>
          <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">
            {source.originalOutput}
          </pre>
        </div>
      )}
    </div>
  );
};

export default TimeTravelHydrationBanner;

import React from "react";

import OllieOwl from "@/icons/ollie-owl.svg?react";
import { ExplainButtonProps, ExplainTarget } from "@/types/assistant-sidebar";
import { CELL_HORIZONTAL_ALIGNMENT } from "@/types/shared";
import { useRequestCopilotAction } from "@/store/CopilotStore";
import TooltipWrapper from "@/shared/TooltipWrapper/TooltipWrapper";
import { cn } from "@/lib/utils";

const buildExplainPrompt = (target: ExplainTarget): string => {
  switch (target.kind) {
    case "trace.error":
    case "span.error":
      return `Explain the root cause of this ${target.kind.startsWith("span") ? "span" : "trace"} error and suggest a concrete fix.`;
    case "trace.duration":
    case "span.duration":
    case "thread.duration":
      return `Analyze why this ${target.kind.split(".")[0]} took longer than expected and identify which step caused the latency bottleneck.`;
    case "trace.cost":
    case "span.cost":
    case "thread.cost":
      return `Break down the token/cost drivers for this ${target.kind.split(".")[0]} and recommend how to reduce spend without hurting quality.`;
    default:
      return "Explain this telemetry item and highlight anomalies or improvements.";
  }
};

const ExplainButton: React.FC<ExplainButtonProps> = ({
  target,
  align = CELL_HORIZONTAL_ALIGNMENT.start,
}) => {
  const requestCopilotAction = useRequestCopilotAction();

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    requestCopilotAction({
      mode: "rca",
      prompt: buildExplainPrompt(target),
      target: {
        kind: target.kind,
        entityId: target.entityId,
        projectId: target.projectId,
        traceId: target.kind.startsWith("trace") ? target.entityId : undefined,
        spanId: target.kind.startsWith("span") ? target.entityId : undefined,
        payload: target.payload,
      },
    });
  };

  return (
    <TooltipWrapper content="Explain with Ollie Copilot">
      <button
        type="button"
        onClick={handleClick}
        aria-label="Explain with Ollie"
        className={cn(
          "absolute top-1/2 z-10 inline-flex -translate-y-1/2 items-center gap-1 rounded-md border border-primary/35 bg-background/95 px-1.5 py-0.5 text-[10px] font-medium text-primary opacity-0 shadow-sm backdrop-blur-sm transition-all hover:border-primary hover:bg-primary/10 group-hover/cell:opacity-100",
          align === CELL_HORIZONTAL_ALIGNMENT.end ? "left-1" : "right-1",
        )}
      >
        <OllieOwl className="size-3 shrink-0" />
        <span>Explain</span>
      </button>
    </TooltipWrapper>
  );
};

export default ExplainButton;

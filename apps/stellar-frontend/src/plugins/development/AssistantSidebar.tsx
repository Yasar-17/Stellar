import React from "react";

import { BridgeSurface } from "@/types/assistant-sidebar";
import CopilotPanel from "@/v2/pages-shared/copilot/CopilotPanel";

interface Props {
  surface?: BridgeSurface;
  onWidthChange: (width: number) => void;
}

const AssistantSidebar: React.FC<Props> = ({ surface = "sidebar", onWidthChange }) => {
  return <CopilotPanel surface={surface} onWidthChange={onWidthChange} />;
};

export default AssistantSidebar;

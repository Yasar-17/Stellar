import { create } from "zustand";
import { ExplainTarget } from "@/types/assistant-sidebar";
import { Filter } from "@/types/filters";
import {
  ASSISTANT_SIDEBAR_DEFAULT_WIDTH,
  getStoredAssistantSidebarWidth,
  setAssistantSidebarOpen,
} from "@/constants/assistantSidebar";
import useAppStore from "@/store/AppStore";

export type CopilotMode = "chat" | "rca" | "nl_filter" | "generate_tests";

export interface CopilotTargetContext {
  kind: ExplainTarget["kind"] | "trace.rca" | "span.rca";
  entityId: string;
  traceId?: string;
  spanId?: string;
  projectId: string;
  label?: string;
  payload?: Record<string, unknown>;
}

export interface CopilotChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: CopilotMode;
  model?: string;
  provider?: string;
  createdAt: number;
  filters?: Filter[];
  affectedSpanId?: string;
  suggestedFix?: string;
  testCases?: Record<string, unknown>[];
  isStreaming?: boolean;
  error?: string;
}

export interface PendingCopilotRequest {
  id: string;
  prompt: string;
  mode: CopilotMode;
  target?: CopilotTargetContext;
}

type CopilotStoreState = {
  mode: CopilotMode;
  selectedModel: string;
  messages: CopilotChatMessage[];
  activeTarget: CopilotTargetContext | null;
  pendingRequest: PendingCopilotRequest | null;
  setMode: (mode: CopilotMode) => void;
  setSelectedModel: (model: string) => void;
  addMessage: (message: CopilotChatMessage) => void;
  updateMessage: (id: string, patch: Partial<CopilotChatMessage>) => void;
  clearMessages: () => void;
  setActiveTarget: (target: CopilotTargetContext | null) => void;
  requestCopilotAction: (params: {
    prompt: string;
    mode: CopilotMode;
    target?: CopilotTargetContext;
  }) => void;
  clearPendingRequest: (id: string) => void;
};

const createId = () => `copilot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const openCopilotSidebar = () => {
  setAssistantSidebarOpen(true);
  const currentWidth = useAppStore.getState().assistantSidebarWidth;
  if (!currentWidth || currentWidth < 260) {
    const stored = getStoredAssistantSidebarWidth();
    useAppStore
      .getState()
      .setAssistantSidebarWidth(stored >= 260 ? stored : ASSISTANT_SIDEBAR_DEFAULT_WIDTH);
  }
};

export const useCopilotStore = create<CopilotStoreState>((set) => ({
  mode: "chat",
  selectedModel: "",
  messages: [],
  activeTarget: null,
  pendingRequest: null,
  setMode: (mode) => set({ mode }),
  setSelectedModel: (selectedModel) => set({ selectedModel }),
  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),
  updateMessage: (id, patch) =>
    set((state) => ({
      messages: state.messages.map((msg) => (msg.id === id ? { ...msg, ...patch } : msg)),
    })),
  clearMessages: () => set({ messages: [] }),
  setActiveTarget: (activeTarget) => set({ activeTarget }),
  requestCopilotAction: ({ prompt, mode, target }) => {
    openCopilotSidebar();
    set((state) => ({
      mode,
      activeTarget: target ?? state.activeTarget,
      pendingRequest: {
        id: createId(),
        prompt,
        mode,
        target: target ?? state.activeTarget ?? undefined,
      },
    }));
  },
  clearPendingRequest: (id) =>
    set((state) => (state.pendingRequest?.id === id ? { pendingRequest: null } : state)),
}));

export const useCopilotMode = () => useCopilotStore((s) => s.mode);
export const useSetCopilotMode = () => useCopilotStore((s) => s.setMode);
export const useCopilotSelectedModel = () => useCopilotStore((s) => s.selectedModel);
export const useSetCopilotSelectedModel = () => useCopilotStore((s) => s.setSelectedModel);
export const useCopilotMessages = () => useCopilotStore((s) => s.messages);
export const useCopilotActiveTarget = () => useCopilotStore((s) => s.activeTarget);
export const useRequestCopilotAction = () => useCopilotStore((s) => s.requestCopilotAction);

import api, { BASE_API_URL } from "@/api/api";
import { processSSEChunk } from "@/api/playground/useCompletionProxyStreaming";
import { Filter } from "@/types/filters";
import { safelyParseJSON } from "@/lib/utils";
import { CopilotMode } from "@/store/CopilotStore";

export const COPILOT_CHAT_ENDPOINT = "/v1/private/copilot/chat";

export interface CopilotApiRequest {
  project_id?: string | null;
  mode: CopilotMode;
  model?: string;
  trace_id?: string | null;
  span_id?: string | null;
  context?: unknown;
  stream: boolean;
  messages: Array<{
    role: "user" | "assistant" | "system";
    content: string;
  }>;
}

export interface CopilotStructuredFilter {
  id: string;
  field: string;
  type: string;
  operator: string;
  key?: string;
  value: string;
}

export interface CopilotApiResponse {
  answer: string;
  mode: CopilotMode;
  model?: string;
  provider?: string;
  filters?: CopilotStructuredFilter[];
  affected_span_id?: string;
  suggested_fix?: string;
  test_cases?: Record<string, unknown>[];
}

export const toTraceFilters = (filters?: CopilotStructuredFilter[]): Filter[] | undefined => {
  if (!filters || filters.length === 0) return undefined;
  return filters.map((f) => ({
    id: f.id,
    field: f.field,
    type: (f.type || "string") as Filter["type"],
    operator: (f.operator || "=") as Filter["operator"],
    key: f.key ?? "",
    value: f.value ?? "",
  }));
};

export const sendCopilotChatNonStreaming = async (
  payload: CopilotApiRequest,
  signal?: AbortSignal,
): Promise<CopilotApiResponse> => {
  const { data } = await api.post<CopilotApiResponse>(
    COPILOT_CHAT_ENDPOINT,
    { ...payload, stream: false },
    { signal },
  );
  return data;
};

export const streamCopilotChat = async ({
  payload,
  workspaceName,
  signal,
  onChunk,
}: {
  payload: CopilotApiRequest;
  workspaceName: string;
  signal: AbortSignal;
  onChunk: (accumulatedText: string) => void;
}): Promise<{
  answer: string;
  model?: string;
  provider?: string;
}> => {
  const response = await fetch(`${BASE_API_URL}${COPILOT_CHAT_ENDPOINT}`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
      "Comet-Workspace": workspaceName,
    },
    body: JSON.stringify({ ...payload, stream: true }),
    signal,
  });

  if (!response.ok) {
    const errText = await response.text();
    const parsed = safelyParseJSON(errText) as {
      message?: string;
      errors?: string[];
    };
    const msg =
      parsed?.message ||
      parsed?.errors?.join(", ") ||
      errText ||
      `Copilot request failed with HTTP ${response.status}`;
    throw new Error(msg);
  }

  const actualModel = response.headers.get("X-Opik-Actual-Model") ?? undefined;
  const provider = response.headers.get("X-Opik-Provider") ?? undefined;

  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("Streaming response body is unavailable.");
  }

  const decoder = new TextDecoder("utf-8");
  let sseBuffer = "";
  let accumulated = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    const decoded = decoder.decode(value, { stream: true });
    const { lines, newBuffer } = processSSEChunk(decoded, sseBuffer);
    sseBuffer = newBuffer;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) continue;
      const rawData = trimmed.slice(5).trim();
      if (!rawData || rawData === "[DONE]") continue;

      const parsed = safelyParseJSON(rawData) as {
        choices?: Array<{
          delta?: { content?: string };
          message?: { content?: string };
        }>;
        code?: number;
        message?: string;
        errors?: string[];
      };

      if (parsed?.errors?.length) {
        throw new Error(parsed.errors.join(", "));
      }
      if (parsed?.code && parsed?.message && !parsed?.choices) {
        throw new Error(parsed.message);
      }

      const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content;
      if (typeof delta === "string" && delta.length > 0) {
        accumulated += delta;
        onChunk(accumulated);
      }
    }
  }

  return { answer: accumulated, model: actualModel, provider };
};

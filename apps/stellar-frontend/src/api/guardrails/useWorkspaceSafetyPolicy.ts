import {
  QueryFunctionContext,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import api, { QueryConfig } from "@/api/api";

export const GUARDRAIL_SAFETY_KEY = "guardrail-safety-policy";
export const GUARDRAIL_SAFETY_ENDPOINT = "/v1/private/guardrails/safety";
export const GUARDRAIL_SANDBOX_ENDPOINT =
  "/v1/private/guardrails/safety/sandbox";

export type GuardrailActionMode = "block" | "redact" | "log_only";

export interface GuardrailSafetyMetrics {
  total_checked: number;
  passed_count: number;
  blocked_count: number;
  redacted_count: number;
  logged_count: number;
}

export interface WorkspaceSafetyPolicy {
  enabled: boolean;
  action: GuardrailActionMode;
  enforce_on_proxy: boolean;
  redact_on_ingest: boolean;
  pii_enabled: boolean;
  pii_threshold: number;
  pii_entities: string[];
  secrets_enabled: boolean;
  secrets_threshold: number;
  prompt_injection_enabled: boolean;
  prompt_injection_threshold: number;
  topic_enabled: boolean;
  restricted_topics: string[];
  json_schema_enabled: boolean;
  required_keys: string[];
  custom_redaction_patterns: string[];
  metrics?: GuardrailSafetyMetrics;
}

export interface GuardrailSandboxRequest {
  text: string;
  action: GuardrailActionMode;
  pii_enabled: boolean;
  pii_threshold: number;
  pii_entities: string[];
  secrets_enabled: boolean;
  secrets_threshold: number;
  prompt_injection_enabled: boolean;
  prompt_injection_threshold: number;
  topic_enabled: boolean;
  restricted_topics: string[];
  json_schema_enabled: boolean;
  required_keys: string[];
  custom_redaction_patterns: string[];
}

export interface GuardrailValidatorFinding {
  validator: string;
  passed: boolean;
  score: number;
  action_taken: string;
  matches: string[];
  detail: string;
}

export interface GuardrailSandboxResponse {
  passed: boolean;
  blocked: boolean;
  action: GuardrailActionMode;
  redacted_text: string;
  evaluation_latency_ms: number;
  results: GuardrailValidatorFinding[];
}

const getWorkspaceSafetyPolicy = async ({ signal }: QueryFunctionContext) => {
  const { data } = await api.get<WorkspaceSafetyPolicy>(
    GUARDRAIL_SAFETY_ENDPOINT,
    { signal },
  );
  return data;
};

export function useWorkspaceSafetyPolicy(
  workspaceName: string,
  options?: QueryConfig<WorkspaceSafetyPolicy>,
) {
  return useQuery({
    queryKey: [GUARDRAIL_SAFETY_KEY, { workspaceName }],
    queryFn: (context) => getWorkspaceSafetyPolicy(context),
    refetchInterval: 30_000,
    ...options,
  });
}

export function useSaveWorkspaceSafetyPolicy(workspaceName: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (policy: WorkspaceSafetyPolicy) => {
      const { data } = await api.put<WorkspaceSafetyPolicy>(
        GUARDRAIL_SAFETY_ENDPOINT,
        policy,
      );
      return data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(
        [GUARDRAIL_SAFETY_KEY, { workspaceName }],
        updated,
      );
    },
  });
}

export function useTestGuardrailSandbox() {
  return useMutation({
    mutationFn: async (payload: GuardrailSandboxRequest) => {
      const { data } = await api.post<GuardrailSandboxResponse>(
        GUARDRAIL_SANDBOX_ENDPOINT,
        payload,
      );
      return data;
    },
  });
}


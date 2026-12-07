import { QueryFunctionContext, useQuery } from "@tanstack/react-query";
import api, { QueryConfig } from "@/api/api";

export const COPILOT_STATUS_KEY = "copilot-status";
export const COPILOT_STATUS_ENDPOINT = "/v1/private/copilot/status";

export interface CopilotProviderModelOption {
  model: string;
  label: string;
  provider: string;
  provider_name?: string;
}

export interface CopilotStatusResponse {
  enabled: boolean;
  has_configured_provider: boolean;
  default_model?: string;
  available_models: CopilotProviderModelOption[];
}

const getCopilotStatus = async ({ signal }: QueryFunctionContext) => {
  const { data } = await api.get<CopilotStatusResponse>(COPILOT_STATUS_ENDPOINT, { signal });
  return data;
};

export default function useCopilotStatus(
  workspaceName: string,
  options?: QueryConfig<CopilotStatusResponse>,
) {
  return useQuery({
    queryKey: [COPILOT_STATUS_KEY, { workspaceName }],
    queryFn: (context) => getCopilotStatus(context),
    staleTime: 30_000,
    ...options,
  });
}

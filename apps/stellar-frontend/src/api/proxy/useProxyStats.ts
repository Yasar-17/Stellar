import { QueryFunctionContext, useQuery } from "@tanstack/react-query";
import api, { QueryConfig } from "@/api/api";

export const PROXY_STATS_KEY = "proxy-gateway-stats";
export const PROXY_STATS_ENDPOINT = "/v1/private/proxy/stats";

export interface ProxyGatewayStats {
  total_requests: number;
  cache_hits: number;
  cache_misses: number;
  cache_hit_rate: number;
  fallback_count: number;
  saved_cost_usd: number;
  saved_tokens: number;
  avg_saved_latency_ms: number;
}

const getProxyStats = async ({ signal }: QueryFunctionContext) => {
  const { data } = await api.get<ProxyGatewayStats>(PROXY_STATS_ENDPOINT, {
    signal,
  });
  return data;
};

export default function useProxyStats(
  workspaceName: string,
  options?: QueryConfig<ProxyGatewayStats>,
) {
  return useQuery({
    queryKey: [PROXY_STATS_KEY, { workspaceName }],
    queryFn: (context) => getProxyStats(context),
    refetchInterval: 30_000,
    ...options,
  });
}

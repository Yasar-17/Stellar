import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api from "@/api/api";
import { LocalAuthSession, LocalUserRole } from "@/store/AuthSessionStore";

export interface LocalUserRecord {
  id: string;
  username: string;
  email: string;
  role: LocalUserRole;
  workspace_id: string;
  workspace_name: string;
  active: boolean;
  created_at: string;
}

export interface LocalApiKeyRecord {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  role: LocalUserRole;
  workspace_id: string;
  workspace_name: string;
  revoked: boolean;
  created_at: string;
  last_used_at?: string;
}

export interface CreateApiKeyResponse {
  api_key: LocalApiKeyRecord;
  raw_key: string;
}

export const AUTH_SESSION_QUERY_KEY = ["local-auth-session"] as const;
export const AUTH_USERS_QUERY_KEY = ["local-auth-users"] as const;
export const AUTH_API_KEYS_QUERY_KEY = ["local-auth-api-keys"] as const;

export const fetchLocalAuthSession = async (): Promise<LocalAuthSession> => {
  const { data } = await api.get<LocalAuthSession>("/v1/private/auth/me");
  return data;
};

export const useLocalAuthSessionQuery = () =>
  useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchLocalAuthSession,
    staleTime: 30_000,
    retry: 1,
  });

export const useLoginMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { identifier: string; password: string }) => {
      const { data } = await api.post<LocalAuthSession>("/v1/private/auth/login", payload);
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, data);
      queryClient.invalidateQueries({ queryKey: ["workspace-permissions"] });
    },
  });
};

export const useRegisterMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      username: string;
      email: string;
      password: string;
      role?: LocalUserRole;
    }) => {
      const { data } = await api.post<LocalAuthSession>("/v1/private/auth/register", payload);
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, data);
      queryClient.invalidateQueries({ queryKey: ["workspace-permissions"] });
    },
  });
};

export const useLogoutMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.post<LocalAuthSession>("/v1/private/auth/logout");
      return data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, data);
      queryClient.removeQueries({ queryKey: AUTH_USERS_QUERY_KEY });
      queryClient.removeQueries({ queryKey: AUTH_API_KEYS_QUERY_KEY });
    },
  });
};

export const useWorkspaceUsersQuery = (enabled: boolean) =>
  useQuery({
    queryKey: AUTH_USERS_QUERY_KEY,
    queryFn: async () => {
      const { data } = await api.get<LocalUserRecord[]>("/v1/private/auth/users");
      return data;
    },
    enabled,
  });

export const useUpdateUserRoleMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { userId: string; role: LocalUserRole; active?: boolean }) => {
      const { data } = await api.put<LocalUserRecord>(
        `/v1/private/auth/users/${payload.userId}/role`,
        { role: payload.role, active: payload.active },
      );
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTH_USERS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: AUTH_SESSION_QUERY_KEY });
    },
  });
};

export const useApiKeysQuery = (enabled = true) =>
  useQuery({
    queryKey: AUTH_API_KEYS_QUERY_KEY,
    queryFn: async () => {
      const { data } = await api.get<LocalApiKeyRecord[]>("/v1/private/auth/api-keys");
      return data;
    },
    enabled,
  });

export const useCreateApiKeyMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: { name: string; role?: LocalUserRole }) => {
      const { data } = await api.post<CreateApiKeyResponse>("/v1/private/auth/api-keys", payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTH_API_KEYS_QUERY_KEY });
    },
  });
};

export const useRevokeApiKeyMutation = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (keyId: string) => {
      await api.delete(`/v1/private/auth/api-keys/${keyId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: AUTH_API_KEYS_QUERY_KEY });
    },
  });
};

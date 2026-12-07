import { create } from "zustand";

export type LocalUserRole = "ADMIN" | "DEVELOPER" | "ANNOTATOR";

export interface LocalAuthSession {
  authenticated: boolean;
  authMode: string;
  requireAuth: boolean;
  userId?: string;
  username?: string;
  email?: string;
  role?: LocalUserRole;
  workspaceId?: string;
  workspaceName?: string;
  permissions: string[];
}

interface AuthSessionStoreState {
  session: LocalAuthSession | null;
  setSession: (session: LocalAuthSession | null) => void;
}

export const useAuthSessionStore = create<AuthSessionStoreState>((set) => ({
  session: null,
  setSession: (session) => set({ session }),
}));

export const useCurrentUserRole = (): LocalUserRole | undefined =>
  useAuthSessionStore((state) => state.session?.role);

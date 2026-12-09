import React from "react";
import { useNavigate } from "@tanstack/react-router";
import { KeyRound, LogOut, Shield, Users, ClipboardCheck, UserCircle2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/ui/dropdown-menu";
import { Button } from "@/ui/button";
import { Tag } from "@/ui/tag";
import { useAuthSessionStore } from "@/store/AuthSessionStore";
import { useLogoutMutation } from "@/api/auth/useLocalAuth";
import useAppStore, { useActiveProjectId } from "@/store/AppStore";
import { CONFIGURATION_TABS } from "@/v2/constants/configuration";

const ROLE_TAG_VARIANT: Record<string, "primary" | "blue" | "yellow"> = {
  ADMIN: "primary",
  DEVELOPER: "blue",
  ANNOTATOR: "yellow",
};

const UserMenu: React.FC = () => {
  const navigate = useNavigate();
  const session = useAuthSessionStore((s) => s.session);
  const setSession = useAuthSessionStore((s) => s.setSession);
  const workspaceName = useAppStore((s) => s.activeWorkspaceName) || "default";
  const activeProjectId = useActiveProjectId();
  const logoutMutation = useLogoutMutation();

  const username = session?.username ?? "admin";
  const role = session?.role ?? "ADMIN";
  const email = session?.email ?? "admin@stellar.local";

  const handleLogout = async () => {
    const next = await logoutMutation.mutateAsync();
    setSession(next);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-2 rounded-lg border-border/80 bg-surface-1 px-2.5 text-foreground shadow-2xs hover:border-foreground/20 hover:bg-surface-2"
        >
          <UserCircle2 className="size-4 text-primary" />
          <span className="comet-body-xs-accented max-w-28 truncate">{username}</span>
          <Tag size="sm" variant={ROLE_TAG_VARIANT[role] ?? "gray"} className="text-[10px]">
            {role}
          </Tag>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="font-normal">
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="comet-body-s-accented truncate text-foreground">{username}</span>
              <Tag size="sm" variant={ROLE_TAG_VARIANT[role] ?? "gray"}>
                {role}
              </Tag>
            </div>
            <span className="comet-body-xs truncate text-muted-slate">{email}</span>
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />

        {role === "ANNOTATOR" && activeProjectId ? (
          <DropdownMenuItem
            onClick={() =>
              navigate({
                to: "/$workspaceName/projects/$projectId/annotation-queues",
                params: { workspaceName, projectId: activeProjectId },
              })
            }
          >
            <ClipboardCheck className="mr-2 size-4" />
            Annotation Queues
          </DropdownMenuItem>
        ) : (
          <>
            <DropdownMenuItem
              onClick={() =>
                navigate({
                  to: "/$workspaceName/configuration",
                  params: { workspaceName },
                  search: { tab: CONFIGURATION_TABS.API_KEYS },
                })
              }
            >
              <KeyRound className="mr-2 size-4" />
              API Keys & SDK Tokens
            </DropdownMenuItem>
            {role === "ADMIN" && (
              <DropdownMenuItem
                onClick={() =>
                  navigate({
                    to: "/$workspaceName/configuration",
                    params: { workspaceName },
                    search: { tab: CONFIGURATION_TABS.MEMBERS },
                  })
                }
              >
                <Users className="mr-2 size-4" />
                Collaborators & RBAC
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onClick={() =>
                navigate({
                  to: "/$workspaceName/configuration",
                  params: { workspaceName },
                  search: { tab: CONFIGURATION_TABS.WORKSPACE_PREFERENCES },
                })
              }
            >
              <Shield className="mr-2 size-4" />
              Workspace Settings
            </DropdownMenuItem>
          </>
        )}

        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={handleLogout}
          disabled={logoutMutation.isPending}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="mr-2 size-4" />
          Sign Out / Switch Account
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default UserMenu;

import React from "react";
import { ShieldAlert, Users } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/card";
import { Tag } from "@/ui/tag";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { Switch } from "@/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/ui/table";
import { LocalUserRole, useAuthSessionStore } from "@/store/AuthSessionStore";
import { useUpdateUserRoleMutation, useWorkspaceUsersQuery } from "@/api/auth/useLocalAuth";
import Loader from "@/shared/Loader/Loader";

const ROLE_DESCRIPTION: Record<LocalUserRole, string> = {
  ADMIN: "Workspace settings, pricing, guardrails, RBAC & API keys",
  DEVELOPER: "Prompts, playground, experiments & trace inspection",
  ANNOTATOR: "Restricted strictly to Annotation Queues & SME evaluation",
};

const CollaboratorsTab: React.FC = () => {
  const session = useAuthSessionStore((s) => s.session);
  const isAdmin = session?.role === "ADMIN";
  const { data: users = [], isLoading } = useWorkspaceUsersQuery(isAdmin);
  const updateRoleMutation = useUpdateUserRoleMutation();

  if (!isAdmin) {
    return (
      <Card className="mt-4">
        <CardContent className="flex items-center gap-3 p-6 text-muted-slate">
          <ShieldAlert className="size-5 shrink-0 text-amber-500" />
          <div className="comet-body-s">
            Only workspace <strong>ADMIN</strong> users can manage collaborators and RBAC roles.
            Your current role is <strong>{session?.role ?? "ANNOTATOR"}</strong>.
          </div>
        </CardContent>
      </Card>
    );
  }

  if (isLoading) {
    return <Loader className="min-h-48" />;
  }

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="comet-body-accented flex items-center gap-2">
            <Users className="size-4 text-primary" />
            Workspace Collaborators & Role-Based Access Control
          </CardTitle>
          <CardDescription>
            Manage self-hosted user accounts, assign RBAC roles, or suspend workspace access.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Scope</TableHead>
                <TableHead className="text-right">Active</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => {
                const isSelf = user.id === session?.userId;
                return (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium text-foreground">
                      <div className="flex items-center gap-2">
                        <span>{user.username}</span>
                        {isSelf && (
                          <Tag size="sm" variant="primary">
                            You
                          </Tag>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-slate">{user.email}</TableCell>
                    <TableCell>
                      <Select
                        value={user.role}
                        disabled={isSelf || updateRoleMutation.isPending}
                        onValueChange={(nextRole) =>
                          updateRoleMutation.mutate({
                            userId: user.id,
                            role: nextRole as LocalUserRole,
                            active: user.active,
                          })
                        }
                      >
                        <SelectTrigger className="h-8 w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ADMIN">ADMIN</SelectItem>
                          <SelectItem value="DEVELOPER">DEVELOPER</SelectItem>
                          <SelectItem value="ANNOTATOR">ANNOTATOR</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell className="comet-body-xs text-muted-slate">
                      {ROLE_DESCRIPTION[user.role]}
                    </TableCell>
                    <TableCell className="text-right">
                      <Switch
                        checked={user.active}
                        disabled={isSelf || updateRoleMutation.isPending}
                        onCheckedChange={(checked) =>
                          updateRoleMutation.mutate({
                            userId: user.id,
                            role: user.role,
                            active: checked,
                          })
                        }
                        aria-label={`Toggle active state for ${user.username}`}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default CollaboratorsTab;

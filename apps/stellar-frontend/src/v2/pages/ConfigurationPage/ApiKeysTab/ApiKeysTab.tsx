import React, { useState } from "react";
import { Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/ui/card";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Tag } from "@/ui/tag";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/ui/table";
import { Alert, AlertDescription } from "@/ui/alert";
import {
  useApiKeysQuery,
  useCreateApiKeyMutation,
  useRevokeApiKeyMutation,
} from "@/api/auth/useLocalAuth";
import { LocalUserRole, useAuthSessionStore } from "@/store/AuthSessionStore";
import Loader from "@/shared/Loader/Loader";

const ApiKeysTab: React.FC = () => {
  const session = useAuthSessionStore((s) => s.session);
  const role = session?.role ?? "DEVELOPER";
  const canCreate = role !== "ANNOTATOR";
  const isAdmin = role === "ADMIN";

  const { data: keys = [], isLoading } = useApiKeysQuery(Boolean(session?.authenticated));
  const createKeyMutation = useCreateApiKeyMutation();
  const revokeKeyMutation = useRevokeApiKeyMutation();

  const [keyName, setKeyName] = useState("");
  const [keyRole, setKeyRole] = useState<LocalUserRole>(role);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyName.trim()) return;
    const res = await createKeyMutation.mutateAsync({
      name: keyName.trim(),
      role: isAdmin ? keyRole : role,
    });
    setRevealedKey(res.raw_key);
    setKeyName("");
    setCopied(false);
  };

  const handleCopy = async () => {
    if (!revealedKey) return;
    await navigator.clipboard.writeText(revealedKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (isLoading) {
    return <Loader className="min-h-48" />;
  }

  return (
    <div className="mt-4 space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="comet-body-accented flex items-center gap-2">
            <KeyRound className="size-4 text-primary" />
            Workspace SDK & Proxy API Keys
          </CardTitle>
          <CardDescription>
            Generate scoped API keys (`stl_...`) for the Python SDK, CI regression gate
            (`stellar-gate`), and OpenAI-compatible LLM Proxy.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {canCreate && (
            <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
              <div className="min-w-56 flex-1 space-y-1.5">
                <Label htmlFor="api-key-name">Key Label</Label>
                <Input
                  id="api-key-name"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder="ci-eval-gate or local-sdk-key"
                  required
                />
              </div>
              {isAdmin && (
                <div className="w-40 space-y-1.5">
                  <Label>Role Scope</Label>
                  <Select value={keyRole} onValueChange={(v) => setKeyRole(v as LocalUserRole)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ADMIN">ADMIN</SelectItem>
                      <SelectItem value="DEVELOPER">DEVELOPER</SelectItem>
                      <SelectItem value="ANNOTATOR">ANNOTATOR</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <Button type="submit" disabled={createKeyMutation.isPending}>
                <Plus className="mr-1.5 size-4" />
                {createKeyMutation.isPending ? "Generating..." : "Create API Key"}
              </Button>
            </form>
          )}

          {revealedKey && (
            <Alert>
              <AlertDescription className="space-y-2">
                <div className="comet-body-xs-accented text-foreground">
                  Save this API key now — it will not be shown again:
                </div>
                <div className="flex items-center gap-2 rounded-md border border-border bg-soft-background px-3 py-2 font-mono text-xs">
                  <span className="flex-1 break-all">{revealedKey}</span>
                  <Button type="button" size="sm" variant="outline" onClick={handleCopy}>
                    {copied ? (
                      <>
                        <Check className="mr-1 size-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="mr-1 size-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Prefix</TableHead>
                <TableHead>Role Scope</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {keys.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-muted-slate">
                    No API keys generated yet.
                  </TableCell>
                </TableRow>
              ) : (
                keys.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium text-foreground">{item.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-slate">
                      {item.key_prefix}
                    </TableCell>
                    <TableCell>
                      <Tag size="sm" variant="gray">
                        {item.role}
                      </Tag>
                    </TableCell>
                    <TableCell>
                      <Tag size="sm" variant={item.revoked ? "red" : "green"}>
                        {item.revoked ? "Revoked" : "Active"}
                      </Tag>
                    </TableCell>
                    <TableCell className="comet-body-xs text-muted-slate">
                      {item.created_at ? new Date(item.created_at).toLocaleDateString() : "-"}
                    </TableCell>
                    <TableCell className="text-right">
                      {!item.revoked && (
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={revokeKeyMutation.isPending}
                          onClick={() => revokeKeyMutation.mutate(item.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="mr-1 size-3.5" />
                          Revoke
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default ApiKeysTab;

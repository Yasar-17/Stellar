import React, { useState } from "react";
import { Shield, KeyRound, UserCheck, Eye, EyeOff, Sparkles } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/ui/card";
import { Button } from "@/ui/button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/ui/tabs";
import { Tag } from "@/ui/tag";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/ui/select";
import { useLoginMutation, useRegisterMutation } from "@/api/auth/useLocalAuth";
import { LocalAuthSession, LocalUserRole } from "@/store/AuthSessionStore";

interface LocalAuthScreenProps {
  onAuthenticated: (session: LocalAuthSession) => void;
}

const DEMO_ACCOUNTS: Array<{
  role: LocalUserRole;
  identifier: string;
  password: string;
  label: string;
  subtitle: string;
}> = [
  {
    role: "ADMIN",
    identifier: "admin@stellar.local",
    password: "stellar-admin",
    label: "Admin",
    subtitle: "Full workspace, guardrails, pricing & RBAC",
  },
  {
    role: "DEVELOPER",
    identifier: "dev@stellar.local",
    password: "stellar-dev",
    label: "Developer",
    subtitle: "Traces, playground, prompts & experiments",
  },
  {
    role: "ANNOTATOR",
    identifier: "annotator@stellar.local",
    password: "stellar-sme",
    label: "SME Annotator",
    subtitle: "Scoped strictly to Annotation Queues & SME review",
  },
];

const LocalAuthScreen: React.FC<LocalAuthScreenProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("admin@stellar.local");
  const [password, setPassword] = useState("stellar-admin");
  const [regUsername, setRegUsername] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regRole, setRegRole] = useState<LocalUserRole>("DEVELOPER");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loginMutation = useLoginMutation();
  const registerMutation = useRegisterMutation();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    try {
      const session = await loginMutation.mutateAsync({ identifier, password });
      onAuthenticated(session);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Invalid credentials";
      setErrorMessage(msg);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    try {
      const session = await registerMutation.mutateAsync({
        username: regUsername,
        email: regEmail,
        password: regPassword,
        role: regRole,
      });
      onAuthenticated(session);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Could not create account";
      setErrorMessage(msg);
    }
  };

  const handleDemoSignIn = async (demo: (typeof DEMO_ACCOUNTS)[number]) => {
    setErrorMessage(null);
    setIdentifier(demo.identifier);
    setPassword(demo.password);
    try {
      const session = await loginMutation.mutateAsync({
        identifier: demo.identifier,
        password: demo.password,
      });
      onAuthenticated(session);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Demo sign-in failed";
      setErrorMessage(msg);
    }
  };

  const isBusy = loginMutation.isPending || registerMutation.isPending;

  return (
    <div className="flex min-h-screen items-center justify-center bg-soft-background p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex flex-col items-center text-center">
          <div className="mb-3 flex size-11 items-center justify-center rounded-xl border border-border bg-background shadow-xs">
            <Sparkles className="size-5 text-primary" />
          </div>
          <h1 className="comet-title-l text-foreground">Stellar Self-Hosted Observability</h1>
          <p className="comet-body-s mt-1 text-muted-slate">
            Sign in to access traces, guardrails, playground, and RBAC workspaces.
          </p>
        </div>

        <Card className="border-border bg-background shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="comet-body-accented flex items-center gap-2">
              <Shield className="size-4 text-primary" />
              Workspace Authentication
            </CardTitle>
            <CardDescription>Local MySQL + BCrypt + JWT cookie session</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs
              value={mode}
              onValueChange={(v) => {
                setMode(v as "login" | "register");
                setErrorMessage(null);
              }}
            >
              <TabsList className="mb-4 grid w-full grid-cols-2">
                <TabsTrigger value="login">Sign In</TabsTrigger>
                <TabsTrigger value="register">Create Account</TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                <form onSubmit={handleLogin} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-identifier">Username or Email</Label>
                    <Input
                      id="login-identifier"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="admin@stellar.local"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="login-password">Password</Label>
                    <div className="relative">
                      <Input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-2.5 top-2.5 text-muted-slate hover:text-foreground"
                        aria-label="Toggle password visibility"
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </div>
                  {errorMessage && <p className="comet-body-xs text-destructive">{errorMessage}</p>}
                  <Button type="submit" className="w-full" disabled={isBusy}>
                    <KeyRound className="mr-1.5 size-4" />
                    {loginMutation.isPending ? "Signing in..." : "Sign In"}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="register">
                <form onSubmit={handleRegister} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-username">Username</Label>
                    <Input
                      id="reg-username"
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="alice"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-email">Email</Label>
                    <Input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="alice@example.com"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-password">Password</Label>
                    <Input
                      id="reg-password"
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      minLength={4}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Workspace Role</Label>
                    <Select value={regRole} onValueChange={(v) => setRegRole(v as LocalUserRole)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="DEVELOPER">
                          DEVELOPER (Prompts, Traces, Experiments)
                        </SelectItem>
                        <SelectItem value="ANNOTATOR">
                          ANNOTATOR (SME Annotation Queues only)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {errorMessage && <p className="comet-body-xs text-destructive">{errorMessage}</p>}
                  <Button type="submit" className="w-full" disabled={isBusy}>
                    <UserCheck className="mr-1.5 size-4" />
                    {registerMutation.isPending ? "Creating account..." : "Create Account"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            <div className="mt-5 border-t border-border pt-4">
              <div className="comet-body-xs-accented mb-2 text-muted-slate">
                Quick Demo Accounts (Seeded RBAC Roles)
              </div>
              <div className="grid gap-1.5">
                {DEMO_ACCOUNTS.map((demo) => (
                  <button
                    key={demo.role}
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleDemoSignIn(demo)}
                    className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-left transition-colors hover:bg-soft-background"
                  >
                    <div>
                      <div className="comet-body-xs-accented text-foreground">{demo.label}</div>
                      <div className="comet-body-xs text-muted-slate">{demo.subtitle}</div>
                    </div>
                    <Tag variant="gray" size="sm">
                      {demo.role}
                    </Tag>
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LocalAuthScreen;

import React, { useState } from "react";
import { Check, Copy, Terminal, Zap } from "lucide-react";
import { Button } from "@/ui/button";
import { cn } from "@/lib/utils";

interface GatewayQuickstartCardProps {
  projectName?: string;
  compact?: boolean;
  className?: string;
}

const GatewayQuickstartCard: React.FC<GatewayQuickstartCardProps> = ({
  projectName = "Default Project",
  compact = false,
  className,
}) => {
  const [lang, setLang] = useState<"python" | "curl">("python");
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";
  const baseUrl = `${origin}/api/v1/proxy`;

  const pythonSnippet = `from openai import OpenAI

client = OpenAI(base_url="${baseUrl}", api_key="opik")
resp = client.chat.completions.create(
    model="gpt-4o-mini",
    messages=[{"role": "user", "content": "Summarize RAG latency tips"}],
    extra_headers={
        "X-Stellar-Project": "${projectName}",
        "X-Stellar-Cache": "true",
        "X-Stellar-Fallback-Model": "ollama/llama3.2",
    },
)`;

  const curlSnippet = `curl -i ${baseUrl}/chat/completions \\
  -H "Content-Type: application/json" \\
  -H "X-Stellar-Project: ${projectName}" \\
  -H "X-Stellar-Cache: true" \\
  -H "X-Stellar-Fallback-Model: ollama/llama3.2" \\
  -d '{"model":"gpt-4o-mini","messages":[{"role":"user","content":"Hello!"}]}'`;

  const activeCode = lang === "python" ? pythonSnippet : curlSnippet;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div
      className={cn(
        "studio-card flex flex-col gap-3 p-4 animate-studio-in",
        compact && "p-3.5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
            <Zap className="size-3.5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                Gateway Quickstart (Zero-Code Tracing + Cache)
              </span>
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                OpenAI-compatible
              </span>
            </div>
            <p className="text-xs text-muted-slate">
              Point any OpenAI SDK or client to{" "}
              <code className="font-mono text-foreground">{baseUrl}</code> for automatic trace
              logging, Redis caching, and 429/5xx failover.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setLang("python")}
              className={cn(
                "rounded px-2 py-0.5 transition-colors",
                lang === "python"
                  ? "bg-background font-medium text-foreground shadow-sm"
                  : "text-muted-slate hover:text-foreground",
              )}
            >
              Python SDK
            </button>
            <button
              type="button"
              onClick={() => setLang("curl")}
              className={cn(
                "rounded px-2 py-0.5 transition-colors",
                lang === "curl"
                  ? "bg-background font-medium text-foreground shadow-sm"
                  : "text-muted-slate hover:text-foreground",
              )}
            >
              cURL
            </button>
          </div>
          <Button type="button" variant="outline" size="2xs" onClick={handleCopy}>
            {copied ? (
              <>
                <Check className="mr-1 size-3 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <Copy className="mr-1 size-3" />
                Copy
              </>
            )}
          </Button>
        </div>
      </div>

      <div className="relative overflow-x-auto rounded-lg border border-border/80 bg-muted/40 p-3">
        <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-muted-slate">
          <Terminal className="size-3" />
          <span>{lang === "python" ? "3-line drop-in OpenAI client" : "HTTP test call"}</span>
        </div>
        <pre className="whitespace-pre font-mono text-[11px] leading-relaxed text-foreground">
          {activeCode}
        </pre>
      </div>
    </div>
  );
};

export default GatewayQuickstartCard;

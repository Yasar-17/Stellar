import React, { useMemo } from "react";
import { CheckCircle2, FileText, Sparkles } from "lucide-react";
import { Span, Trace } from "@/types/traces";
import { cn } from "@/lib/utils";

export type ExtractedChunk = {
  id: string;
  source?: string;
  score?: number;
  text: string;
};

export type RagContextExtraction = {
  chunks: ExtractedChunk[];
  answerText: string;
};

const CONTEXT_KEYS = [
  "contexts",
  "context",
  "documents",
  "chunks",
  "retrieved_documents",
  "retrieved_chunks",
  "passages",
];

const ANSWER_KEYS = ["answer", "response", "output", "text", "content", "reply"];

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "from",
  "are",
  "was",
  "were",
  "have",
  "has",
  "been",
  "into",
  "your",
  "about",
  "which",
  "their",
  "there",
  "would",
  "could",
  "should",
]);

const normalizeChunkItem = (raw: unknown, idx: number, prefix = "chunk"): ExtractedChunk | null => {
  if (typeof raw === "string" && raw.trim().length > 0) {
    return { id: `${prefix}-${idx}`, text: raw.trim() };
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const text =
      (typeof obj.page_content === "string" && obj.page_content) ||
      (typeof obj.text === "string" && obj.text) ||
      (typeof obj.content === "string" && obj.content) ||
      (typeof obj.chunk === "string" && obj.chunk) ||
      (typeof obj.document === "string" && obj.document) ||
      "";
    if (!text.trim()) return null;
    const score =
      typeof obj.score === "number"
        ? obj.score
        : typeof obj.similarity === "number"
          ? obj.similarity
          : undefined;
    const source =
      (typeof obj.source === "string" && obj.source) ||
      (typeof obj.title === "string" && obj.title) ||
      (obj.metadata &&
      typeof obj.metadata === "object" &&
      typeof (obj.metadata as Record<string, unknown>).source === "string"
        ? ((obj.metadata as Record<string, unknown>).source as string)
        : undefined);
    return {
      id: `${prefix}-${idx}`,
      source,
      score,
      text: text.trim(),
    };
  }
  return null;
};

const extractChunksFromObject = (obj: unknown, prefix: string): ExtractedChunk[] => {
  if (!obj || typeof obj !== "object") return [];
  const record = obj as Record<string, unknown>;
  for (const key of CONTEXT_KEYS) {
    const val = record[key];
    if (Array.isArray(val)) {
      const items = val
        .map((item, idx) => normalizeChunkItem(item, idx, `${prefix}-${key}`))
        .filter((x): x is ExtractedChunk => Boolean(x));
      if (items.length > 0) return items;
    } else if (typeof val === "string" && val.trim().length > 20) {
      return [{ id: `${prefix}-${key}-0`, text: val.trim() }];
    }
  }
  return [];
};

const extractAnswerText = (output: unknown): string => {
  if (typeof output === "string") return output.trim();
  if (!output || typeof output !== "object") return "";
  const record = output as Record<string, unknown>;
  for (const key of ANSWER_KEYS) {
    const val = record[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  if (Array.isArray(record.choices) && record.choices.length > 0) {
    const first = record.choices[0] as Record<string, unknown>;
    const msg = first?.message as Record<string, unknown> | undefined;
    if (typeof msg?.content === "string") return msg.content.trim();
  }
  return JSON.stringify(output, null, 2);
};

export const extractRagContext = (
  data: Trace | Span,
  spans?: Span[],
): RagContextExtraction | null => {
  const chunks: ExtractedChunk[] = [
    ...extractChunksFromObject(data.input, "input"),
    ...extractChunksFromObject(data.metadata, "meta"),
  ];

  if (chunks.length === 0 && spans?.length) {
    spans.forEach((s, idx) => {
      const nameLower = (s.name || "").toLowerCase();
      if (
        nameLower.includes("retriev") ||
        nameLower.includes("rag") ||
        nameLower.includes("vector") ||
        nameLower.includes("search")
      ) {
        chunks.push(
          ...extractChunksFromObject(s.output, `span-${idx}`),
          ...extractChunksFromObject(s.input, `span-in-${idx}`),
        );
      }
    });
  }

  const answerText = extractAnswerText(data.output);
  if (chunks.length === 0 || !answerText) return null;

  return { chunks, answerText };
};

const tokenize = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));

type GroundingTabProps = {
  extraction: RagContextExtraction;
};

const GroundingTab: React.FC<GroundingTabProps> = ({ extraction }) => {
  const { chunks, answerText } = extraction;

  const { chunkWords, coveragePct, highlightedSentences } = useMemo(() => {
    const words = new Set<string>();
    chunks.forEach((c) => {
      tokenize(c.text).forEach((w) => words.add(w));
    });

    const answerTokens = tokenize(answerText);
    const matchedTokens = answerTokens.filter((w) => words.has(w));
    const pct =
      answerTokens.length > 0 ? Math.round((matchedTokens.length / answerTokens.length) * 100) : 0;

    const sentences = answerText.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 0);

    const evaluated = sentences.map((sentence) => {
      const tokens = tokenize(sentence);
      if (tokens.length === 0) {
        return { sentence, grounded: false, overlapCount: 0 };
      }
      const overlap = tokens.filter((t) => words.has(t)).length;
      return {
        sentence,
        grounded: overlap / tokens.length >= 0.35,
        overlapCount: overlap,
      };
    });

    return {
      chunkWords: words,
      coveragePct: pct,
      highlightedSentences: evaluated,
    };
  }, [chunks, answerText]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface-2/60 px-3 py-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 text-primary" />
          <span>
            Comparing <strong className="text-foreground tabular-nums">{chunks.length}</strong>{" "}
            retrieved context chunk{chunks.length === 1 ? "" : "s"} against the generated response
          </span>
        </div>
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums",
            coveragePct >= 60
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
          )}
        >
          <CheckCircle2 className="size-3" />
          {coveragePct}% lexical term overlap
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2.5">
          <h4 className="comet-body-xs-accented flex items-center gap-1.5 text-muted-foreground">
            <FileText className="size-3.5 text-sky-500" />
            Retrieved Context ({chunks.length})
          </h4>
          <div className="space-y-2">
            {chunks.map((chunk, idx) => (
              <div
                key={chunk.id}
                className="rounded-lg border border-border bg-surface-1 p-3 text-xs"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                    Chunk #{idx + 1}
                    {chunk.source ? ` · ${chunk.source}` : ""}
                  </span>
                  {chunk.score != null && (
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      Score: {chunk.score.toFixed(3)}
                    </span>
                  )}
                </div>
                <p className="whitespace-pre-wrap leading-relaxed text-foreground/90">
                  {chunk.text}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2.5">
          <h4 className="comet-body-xs-accented flex items-center gap-1.5 text-muted-foreground">
            <Sparkles className="size-3.5 text-emerald-500" />
            Generated Answer Grounding
          </h4>
          <div className="rounded-lg border border-border bg-surface-1 p-3.5 text-xs leading-relaxed">
            {highlightedSentences.length > 0 ? (
              <div className="space-y-1.5">
                {highlightedSentences.map((item, i) => (
                  <span
                    key={i}
                    title={
                      item.grounded
                        ? `Grounded (${item.overlapCount} overlapping terms from ${chunkWords.size} context terms)`
                        : "Low direct lexical overlap with retrieved context"
                    }
                    className={cn(
                      "mr-1 inline rounded px-1 py-0.5",
                      item.grounded
                        ? "bg-emerald-500/12 text-foreground"
                        : "bg-amber-500/10 text-foreground/90",
                    )}
                  >
                    {item.sentence}
                  </span>
                ))}
              </div>
            ) : (
              <p className="whitespace-pre-wrap text-foreground">{answerText}</p>
            )}
            <div className="mt-3 flex items-center gap-4 border-t border-border/70 pt-2 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500/60" />
                Context-supported sentence
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-amber-500/60" />
                Verify / low overlap
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GroundingTab;

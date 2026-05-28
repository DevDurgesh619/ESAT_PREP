// Stage G.1 — LLM-backed cross-session insight provider.
//
// Layered: this runs IN ADDITION TO the templated `defaultInsightProvider`.
// On any failure (flag off, missing key, error, timeout, malformed response)
// it returns null and the caller renders nothing. The templated headline
// remains the canonical source of truth — this provider never replaces it.
//
// Hard guarantees:
//   - 8-second timeout. Never blocks the page longer.
//   - Zod-validated structured output. Malformed → null.
//   - Topic names cited by the model must appear in the input. Out-of-set
//     citations are filtered out (cheap hallucination guard).
//   - In-memory LRU cache by (userId, sessionId). Bounded to LRU_MAX entries.
//   - Never throws to the caller.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { CrossSessionContext } from "./cross-session-context";

export type CrossSessionNarrative = {
  summary: string;
  recurringPatterns: Array<{ topic: string; observation: string }>;
};

const NarrativeSchema = z.object({
  summary: z.string().min(1).max(1000),
  recurringPatterns: z
    .array(
      z.object({
        topic: z.string().min(1).max(200),
        observation: z.string().min(1).max(500),
      }),
    )
    .max(3),
});

const DEFAULT_MODEL = "claude-sonnet-4-6";
const REQUEST_TIMEOUT_MS = 8_000;
const LRU_MAX = 100;

type CacheValue = { value: CrossSessionNarrative | null; ts: number };
const cache = new Map<string, CacheValue>();

function cacheGet(key: string): CrossSessionNarrative | null | undefined {
  const v = cache.get(key);
  if (!v) return undefined;
  // Re-insert to update LRU order.
  cache.delete(key);
  cache.set(key, v);
  return v.value;
}

function cacheSet(key: string, value: CrossSessionNarrative | null): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, { value, ts: Date.now() });
  while (cache.size > LRU_MAX) {
    const first = cache.keys().next().value;
    if (first === undefined) break;
    cache.delete(first);
  }
}

function isEnabled(): boolean {
  return process.env.ENABLE_LLM_INSIGHTS === "true";
}

function summariseSession(s: {
  module: string | null;
  perAction: CrossSessionContext["current"]["perAction"];
}): { module: string | null; classifications: Record<string, number>; topics: string[] } {
  const classifications: Record<string, number> = {};
  const topics = new Set<string>();
  for (const a of s.perAction) {
    classifications[a.classification] = (classifications[a.classification] ?? 0) + 1;
    if (a.primaryTopicGroupName) topics.add(a.primaryTopicGroupName);
  }
  return { module: s.module, classifications, topics: Array.from(topics) };
}

function buildPrompt(ctx: CrossSessionContext): {
  system: string;
  user: string;
  allowedTopics: Set<string>;
} {
  const current = summariseSession({
    module: ctx.current.module,
    perAction: ctx.current.perAction,
  });
  const prior = ctx.prior.map((p) =>
    summariseSession({ module: p.module, perAction: p.perAction }),
  );
  const allowedTopics = new Set<string>(current.topics);
  for (const p of prior) for (const t of p.topics) allowedTopics.add(t);

  const system = [
    "You are a tutor reviewing a student's recent practice sessions.",
    "Tone: factual, observational, supportive — never motivational filler.",
    "No emojis. No exclamation points.",
    "Cite only topics that appear in the input data.",
    "If no clear cross-session pattern exists, return an empty recurringPatterns array.",
    "Respond ONLY with valid JSON matching this schema:",
    '{ "summary": string (1-3 sentences), "recurringPatterns": [{ "topic": string, "observation": string }] (0-3 entries) }',
  ].join("\n");

  const user = [
    `Current session context: ${ctx.current.context} · module: ${current.module ?? "n/a"}`,
    `Current session outcomes: ${JSON.stringify(current.classifications)}`,
    `Current session topics: ${JSON.stringify(current.topics)}`,
    "",
    `Prior ${prior.length} sessions (most recent first):`,
    ...prior.map(
      (p, i) =>
        `  [${i + 1}] module=${p.module ?? "n/a"} outcomes=${JSON.stringify(p.classifications)} topics=${JSON.stringify(p.topics)}`,
    ),
    "",
    "Identify up to 3 cross-session patterns the student should know about. " +
      "Each pattern must cite a topic from the input data verbatim. The summary " +
      "should reflect the trend across the prior sessions plus the current one.",
  ].join("\n");

  return { system, user, allowedTopics };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("llm-insight timeout")), ms);
    p.then((v) => {
      clearTimeout(t);
      resolve(v);
    }).catch((e) => {
      clearTimeout(t);
      reject(e);
    });
  });
}

function extractJson(text: string): unknown | null {
  // Models sometimes wrap JSON in code fences. Strip and parse.
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Try to locate a `{...}` block as a last resort.
    const m = trimmed.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try {
      return JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
}

export async function llmCrossSessionInsight(
  ctx: CrossSessionContext,
  opts?: {
    userId: string;
    currentSessionId: string;
    client?: Pick<Anthropic, "messages">;
  },
): Promise<CrossSessionNarrative | null> {
  if (!isEnabled()) return null;
  if (!process.env.ANTHROPIC_API_KEY) return null;
  // No prior history → nothing cross-session to say.
  if (ctx.prior.length === 0) return null;

  const cacheKey = opts ? `${opts.userId}:${opts.currentSessionId}` : null;
  if (cacheKey) {
    const hit = cacheGet(cacheKey);
    if (hit !== undefined) return hit;
  }

  try {
    const client: Pick<Anthropic, "messages"> =
      opts?.client ??
      (new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }) as unknown as Pick<
        Anthropic,
        "messages"
      >);
    const { system, user, allowedTopics } = buildPrompt(ctx);

    const response = await withTimeout(
      client.messages.create({
        model: process.env.LLM_INSIGHTS_MODEL ?? DEFAULT_MODEL,
        max_tokens: 600,
        system,
        messages: [{ role: "user", content: user }],
      }),
      REQUEST_TIMEOUT_MS,
    );

    // The SDK returns `content` as an array of typed blocks; we expect a
    // single text block. Defensively walk and pick the first text payload.
    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      if (cacheKey) cacheSet(cacheKey, null);
      return null;
    }
    const parsed = extractJson(textBlock.text);
    if (!parsed) {
      if (cacheKey) cacheSet(cacheKey, null);
      return null;
    }
    const validated = NarrativeSchema.safeParse(parsed);
    if (!validated.success) {
      if (cacheKey) cacheSet(cacheKey, null);
      return null;
    }

    // Cheap hallucination guard: drop any pattern whose topic isn't in the
    // input set. If allowedTopics is empty (no topics in input), drop all.
    const filteredPatterns = validated.data.recurringPatterns.filter((p) =>
      allowedTopics.has(p.topic),
    );
    const result: CrossSessionNarrative = {
      summary: validated.data.summary.trim(),
      recurringPatterns: filteredPatterns,
    };
    if (cacheKey) cacheSet(cacheKey, result);
    return result;
  } catch (e) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[llm-insight] failed (non-fatal)", e);
    }
    if (cacheKey) cacheSet(cacheKey, null);
    return null;
  }
}

// Test helper — clears the in-memory LRU so unit tests don't leak state.
export function __resetCacheForTests(): void {
  cache.clear();
}

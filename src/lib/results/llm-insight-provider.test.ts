// Stage G.1 — contract tests for the layered LLM insight provider.
// All paths must fail-silent (return null) rather than throw.
import { describe, it, expect, beforeEach, afterAll } from "vitest";
import {
  llmCrossSessionInsight,
  __resetCacheForTests,
} from "./llm-insight-provider";
import type { CrossSessionContext } from "./cross-session-context";

// Minimal fake client implementing just the `.messages.create` shape we use.
function makeClient(reply: string | (() => Promise<{ content: Array<{ type: string; text?: string }> }>)) {
  return {
    messages: {
      create: typeof reply === "string"
        ? async () => ({ content: [{ type: "text", text: reply }] })
        : reply,
    },
  } as unknown as Parameters<typeof llmCrossSessionInsight>[1] extends infer T
    ? T extends { client: infer C } | undefined
      ? C
      : never
    : never;
}

const SAMPLE_CTX: CrossSessionContext = {
  current: {
    context: "pacing_trainer",
    module: "m1",
    perAction: [
      {
        classification: "wrong_slow",
        timeSpentSeconds: 180,
        targetSeconds: 90,
        primaryTopicGroupSlug: "kinematics",
        primaryTopicGroupName: "Kinematics",
      },
    ],
  },
  prior: [
    {
      sessionId: "00000000-0000-0000-0000-000000000001",
      completedAt: new Date(),
      module: "m1",
      perAction: [
        {
          classification: "wrong_slow",
          timeSpentSeconds: 200,
          targetSeconds: 90,
          primaryTopicGroupSlug: "kinematics",
          primaryTopicGroupName: "Kinematics",
        },
      ],
    },
  ],
};

const ORIGINAL_ENV = { ...process.env };

beforeEach(() => {
  __resetCacheForTests();
  process.env = { ...ORIGINAL_ENV };
});

afterAll(() => {
  process.env = ORIGINAL_ENV;
});

describe("llmCrossSessionInsight", () => {
  it("returns null when ENABLE_LLM_INSIGHTS is unset", async () => {
    delete process.env.ENABLE_LLM_INSIGHTS;
    process.env.ANTHROPIC_API_KEY = "test-key";
    const result = await llmCrossSessionInsight(SAMPLE_CTX);
    expect(result).toBeNull();
  });

  it("returns null when ANTHROPIC_API_KEY is missing", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    delete process.env.ANTHROPIC_API_KEY;
    const result = await llmCrossSessionInsight(SAMPLE_CTX);
    expect(result).toBeNull();
  });

  it("returns null when prior session list is empty", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    const result = await llmCrossSessionInsight({
      current: SAMPLE_CTX.current,
      prior: [],
    });
    expect(result).toBeNull();
  });

  it("parses a valid JSON reply into a CrossSessionNarrative", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    const client = makeClient(
      JSON.stringify({
        summary: "You ran over target on kinematics twice in a row.",
        recurringPatterns: [
          { topic: "Kinematics", observation: "Consistently slow despite arriving at the right method." },
        ],
      }),
    );
    const result = await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    expect(result).not.toBeNull();
    expect(result!.summary).toContain("kinematics");
    expect(result!.recurringPatterns).toHaveLength(1);
    expect(result!.recurringPatterns[0]!.topic).toBe("Kinematics");
  });

  it("drops patterns whose topic isn't in the input set (hallucination guard)", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    const client = makeClient(
      JSON.stringify({
        summary: "Mixed signal across sessions.",
        recurringPatterns: [
          { topic: "Kinematics", observation: "Real input topic." },
          { topic: "Quantum Mechanics", observation: "Made-up topic not in input." },
        ],
      }),
    );
    const result = await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    expect(result?.recurringPatterns).toHaveLength(1);
    expect(result?.recurringPatterns[0]!.topic).toBe("Kinematics");
  });

  it("returns null on malformed JSON reply", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    const client = makeClient("not valid json at all");
    const result = await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    expect(result).toBeNull();
  });

  it("returns null on schema-invalid reply", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    const client = makeClient(
      JSON.stringify({ wrong: "shape", recurringPatterns: 123 }),
    );
    const result = await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    expect(result).toBeNull();
  });

  it("returns null when the client throws", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    const client = makeClient(async () => {
      throw new Error("API exploded");
    });
    const result = await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    expect(result).toBeNull();
  });

  it("caches results by (userId, sessionId) — second call doesn't re-invoke the client", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    let calls = 0;
    const client = makeClient(async () => {
      calls += 1;
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ summary: "stable", recurringPatterns: [] }),
          },
        ],
      };
    });
    await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    expect(calls).toBe(1);
  });

  it("strips code-fenced JSON before parsing", async () => {
    process.env.ENABLE_LLM_INSIGHTS = "true";
    process.env.ANTHROPIC_API_KEY = "test-key";
    const fenced = "```json\n" + JSON.stringify({
      summary: "Fenced reply parsed fine.",
      recurringPatterns: [],
    }) + "\n```";
    const client = makeClient(fenced);
    const result = await llmCrossSessionInsight(SAMPLE_CTX, {
      userId: "u",
      currentSessionId: "s",
      client: client as never,
    });
    expect(result?.summary).toContain("Fenced");
  });
});

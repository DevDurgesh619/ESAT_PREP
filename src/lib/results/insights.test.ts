import { describe, expect, test } from "vitest";
import type { OutcomeClassification } from "@/db/enums";
import { generateInsight, type SessionContext, type SessionActionForInsight } from "./insights";

function act(
  classification: OutcomeClassification,
  opts: {
    timeRatio?: number;
    target?: number;
    topicSlug?: string | null;
    topicName?: string | null;
  } = {},
): SessionActionForInsight {
  const target = opts.target ?? 60;
  return {
    classification,
    timeSpentSeconds: Math.round(target * (opts.timeRatio ?? 1.0)),
    targetSeconds: target,
    primaryTopicGroupSlug: opts.topicSlug ?? null,
    primaryTopicGroupName: opts.topicName ?? null,
  };
}

function ctx(actions: SessionActionForInsight[]): SessionContext {
  return { context: "pacing_trainer", module: "m1", perAction: actions };
}

describe("generateInsight — headline taxonomy", () => {
  test("empty session → mixed fallback", () => {
    const r = generateInsight(ctx([]));
    expect(r.headlineKey).toBe("mixed");
    expect(r.suggestion).toBeNull();
  });

  test("fast_failing: avg<0.7 and wrong-rate >40%", () => {
    // 10 actions: 5 wrong_fast + 5 correct_fast, all at 0.5× target
    const actions = [
      ...Array.from({ length: 5 }, () => act("wrong_fast", { timeRatio: 0.5 })),
      ...Array.from({ length: 5 }, () => act("correct_fast", { timeRatio: 0.5 })),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("fast_failing");
    expect(r.suggestion?.href).toContain("/practice/pacing/start?module=m1");
  });

  test("fast_inaccurate: avg<0.7 and wrong-rate in [0.25, 0.40]", () => {
    // 10 actions: 3 wrong_fast + 7 correct_fast, all at 0.5× target (wrong-rate 30%)
    const actions = [
      ...Array.from({ length: 3 }, () => act("wrong_fast", { timeRatio: 0.5 })),
      ...Array.from({ length: 7 }, () => act("correct_fast", { timeRatio: 0.5 })),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("fast_inaccurate");
  });

  test("boundary: wrong-rate exactly 0.40 → fast_inaccurate (closed top of band)", () => {
    // 10 actions: 4 wrong_fast + 6 correct_fast, fast
    const actions = [
      ...Array.from({ length: 4 }, () => act("wrong_fast", { timeRatio: 0.5 })),
      ...Array.from({ length: 6 }, () => act("correct_fast", { timeRatio: 0.5 })),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("fast_inaccurate");
  });

  test("boundary: wrong-rate just over 0.40 → fast_failing", () => {
    // 10 actions: 5 wrong_fast + 5 correct_fast → 50% wrong, fast
    const actions = [
      ...Array.from({ length: 5 }, () => act("wrong_fast", { timeRatio: 0.5 })),
      ...Array.from({ length: 5 }, () => act("correct_fast", { timeRatio: 0.5 })),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("fast_failing");
  });

  test("slow_accurate: avg>1.3 and correct-rate ≥70%", () => {
    const actions = [
      ...Array.from({ length: 8 }, () =>
        act("correct_slow", { timeRatio: 1.5 }),
      ),
      ...Array.from({ length: 2 }, () => act("wrong_slow", { timeRatio: 1.5 })),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("slow_accurate");
    expect(r.suggestion?.href).toContain("count=8");
  });

  test("abandoned_well: ≥20% abandons and ≥50% correct", () => {
    const actions = [
      ...Array.from({ length: 5 }, () =>
        act("correct_fast", { timeRatio: 1.0 }),
      ),
      ...Array.from({ length: 2 }, () =>
        act("wrong_strategic_abandon", { timeRatio: 0.3 }),
      ),
      ...Array.from({ length: 3 }, () => act("correct_slow", { timeRatio: 1.1 })),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("abandoned_well");
  });

  test("time_ran_out: ≥25% unanswered", () => {
    const actions = [
      ...Array.from({ length: 7 }, () => act("correct_fast", { timeRatio: 1.0 })),
      ...Array.from({ length: 3 }, () => act("unanswered", { timeRatio: 0 })),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("time_ran_out");
    expect(r.suggestion?.href).toContain("count=5");
  });

  test("strong_session: correct_fast ≥75%", () => {
    const actions = Array.from({ length: 10 }, (_, i) =>
      i < 8
        ? act("correct_fast", { timeRatio: 1.0 })
        : act("correct_slow", { timeRatio: 1.1 }),
    );
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("strong_session");
    expect(r.suggestion?.href).toContain("/mock/start?module=m1");
  });

  test("boundary: correct_fast / total = 0.74 → mixed", () => {
    // 100 actions: 74 correct_fast + 26 correct_slow, normal pace
    const actions = [
      ...Array.from({ length: 74 }, () =>
        act("correct_fast", { timeRatio: 1.0 }),
      ),
      ...Array.from({ length: 26 }, () =>
        act("correct_slow", { timeRatio: 1.1 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("mixed");
  });

  test("boundary: correct_fast / total = 0.75 → strong_session", () => {
    const actions = [
      ...Array.from({ length: 75 }, () =>
        act("correct_fast", { timeRatio: 1.0 }),
      ),
      ...Array.from({ length: 25 }, () =>
        act("correct_slow", { timeRatio: 1.1 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("strong_session");
  });

  test("mixed fallback emits no suggestion", () => {
    // 5/5 split with normal pace — nothing triggers.
    const actions = [
      ...Array.from({ length: 5 }, () =>
        act("correct_fast", { timeRatio: 1.0 }),
      ),
      ...Array.from({ length: 5 }, () =>
        act("wrong_slow", { timeRatio: 1.0 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.headlineKey).toBe("mixed");
    expect(r.suggestion).toBeNull();
  });
});

describe("generateInsight — takeaways", () => {
  test("topic concentration suppressed at total_wrong = 4", () => {
    // 4 wrong, all on the same topic (concentrated, but small).
    const actions = [
      ...Array.from({ length: 4 }, () =>
        act("wrong_fast", {
          timeRatio: 0.5,
          topicSlug: "m1.algebra",
          topicName: "Algebra",
        }),
      ),
      ...Array.from({ length: 16 }, () =>
        act("correct_fast", { timeRatio: 0.5 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    // No topic bullet at total_wrong=4.
    expect(r.takeaways.find((t) => t.includes("Algebra"))).toBeUndefined();
  });

  test("topic concentration emitted at total_wrong = 5 with ≥30% concentration", () => {
    const actions = [
      ...Array.from({ length: 5 }, () =>
        act("wrong_fast", {
          timeRatio: 0.5,
          topicSlug: "m1.algebra",
          topicName: "Algebra",
        }),
      ),
      ...Array.from({ length: 15 }, () =>
        act("correct_fast", { timeRatio: 0.5 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(
      r.takeaways.some((t) => t.includes("5 of 5 wrong answers were on Algebra")),
    ).toBe(true);
  });

  test("topic concentration not emitted when no single group dominates", () => {
    const actions = [
      act("wrong_fast", { timeRatio: 0.5, topicSlug: "t1", topicName: "T1" }),
      act("wrong_fast", { timeRatio: 0.5, topicSlug: "t2", topicName: "T2" }),
      act("wrong_fast", { timeRatio: 0.5, topicSlug: "t3", topicName: "T3" }),
      act("wrong_fast", { timeRatio: 0.5, topicSlug: "t4", topicName: "T4" }),
      act("wrong_fast", { timeRatio: 0.5, topicSlug: "t5", topicName: "T5" }),
      ...Array.from({ length: 15 }, () =>
        act("correct_fast", { timeRatio: 0.5 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    // No topic >= 30%, so no topic bullet.
    expect(
      r.takeaways.some((t) => /wrong answers were on T\d/.test(t)),
    ).toBe(false);
  });

  test("pacing fact emitted when avg ratio < 0.7 or > 1.3", () => {
    const actions = [
      ...Array.from({ length: 6 }, () =>
        act("correct_fast", { timeRatio: 0.4, target: 60 }),
      ),
      ...Array.from({ length: 4 }, () =>
        act("wrong_fast", { timeRatio: 0.4, target: 60 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(
      r.takeaways.some((t) => /Average time was \d+s vs target \d+s/.test(t)),
    ).toBe(true);
  });

  test("classification fact emitted when one wrong-class dominates ≥50%", () => {
    // 5 wrong: 4 wrong_slow + 1 wrong_fast. Topic spread to avoid concentration.
    const actions = [
      ...Array.from({ length: 4 }, () =>
        act("wrong_slow", { timeRatio: 1.5, target: 60 }),
      ),
      act("wrong_fast", { timeRatio: 0.5, target: 60 }),
      ...Array.from({ length: 5 }, () =>
        act("correct_fast", { timeRatio: 0.5, target: 60 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(
      r.takeaways.some((t) =>
        t.includes("4 of 5 wrong answers were wrong despite extra time"),
      ),
    ).toBe(true);
  });

  test("takeaways capped at 3", () => {
    // Trigger all three: topic concentration + pacing + classification.
    const actions = [
      ...Array.from({ length: 5 }, () =>
        act("wrong_slow", {
          timeRatio: 1.5,
          topicSlug: "m1.algebra",
          topicName: "Algebra",
        }),
      ),
      ...Array.from({ length: 5 }, () =>
        act("correct_slow", { timeRatio: 1.5 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.takeaways.length).toBeLessThanOrEqual(3);
  });
});

describe("generateInsight — suggested-action URLs", () => {
  test("fast_failing with concentrated topic links to topic-targeted practice", () => {
    const actions = [
      ...Array.from({ length: 5 }, () =>
        act("wrong_fast", {
          timeRatio: 0.5,
          topicSlug: "m1.algebra",
          topicName: "Algebra",
        }),
      ),
      ...Array.from({ length: 5 }, () =>
        act("correct_fast", { timeRatio: 0.5 }),
      ),
    ];
    const r = generateInsight(ctx(actions));
    expect(r.suggestion?.href).toContain("topic_group=m1.algebra");
    expect(r.suggestion?.label).toContain("deliberate pace");
  });

  test("strong_session links to a full mock", () => {
    const actions = Array.from({ length: 10 }, () =>
      act("correct_fast", { timeRatio: 1.0 }),
    );
    const r = generateInsight(ctx(actions));
    expect(r.suggestion?.href).toBe("/mock/start?module=m1");
  });
});

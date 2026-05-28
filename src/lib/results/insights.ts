// Stage F.5 — templated insight engine. Pure function. Walks heuristics in
// a fixed order; first match wins. The pluggable hook (`InsightProvider`)
// lets an LLM-backed implementation replace this without touching the
// result pages.
//
// Voice direction (user-set): declarative, observational, not congratulatory.
// "You held the line on accuracy and pace" — not "Strong session — nice work."
import type { Module, OutcomeClassification } from "@/db/enums";

export type SessionActionForInsight = {
  classification: OutcomeClassification;
  timeSpentSeconds: number;
  targetSeconds: number;
  // Level-1 topic group for concentration takeaways. Nullable: items at
  // level-1 (no parent) report themselves as the group.
  primaryTopicGroupSlug: string | null;
  primaryTopicGroupName: string | null;
};

export type SessionContext = {
  context: "pacing_trainer" | "mock" | "diagnostic";
  module: Module | null;
  perAction: SessionActionForInsight[];
};

export type InsightHeadlineKey =
  | "fast_failing"
  | "fast_inaccurate"
  | "slow_accurate"
  | "abandoned_well"
  | "time_ran_out"
  | "strong_session"
  | "mixed";

export type InsightCopy = {
  headlineKey: InsightHeadlineKey;
  headline: string;
  takeaways: string[];
  suggestion: { label: string; href: string } | null;
};

export type InsightProvider = (ctx: SessionContext) => InsightCopy;

const CLASSIFICATION_LABEL: Record<OutcomeClassification, string> = {
  correct_fast: "correct and within pace",
  correct_slow: "correct but slow",
  wrong_fast: "wrong and rushed",
  wrong_slow: "wrong despite extra time",
  wrong_strategic_abandon: "skipped strategically",
  unanswered: "left blank",
  na: "unscored",
};

const MIXED_HEADLINE =
  "Mixed result. The breakdown below shows where time and accuracy diverged.";

/**
 * Generate insight copy for a single session. Pure; deterministic; no
 * external I/O. The function does NOT short-circuit on tiny sessions —
 * callers may receive a `mixed` fallback for a 1-question session, which
 * is the right behavior (nothing useful to say).
 */
export function generateInsight(ctx: SessionContext): InsightCopy {
  const total = ctx.perAction.length;
  if (total === 0) {
    return {
      headlineKey: "mixed",
      headline: MIXED_HEADLINE,
      takeaways: [],
      suggestion: null,
    };
  }

  const counts = countByClassification(ctx.perAction);
  const correctFast = counts.correct_fast ?? 0;
  const correctSlow = counts.correct_slow ?? 0;
  const wrongFast = counts.wrong_fast ?? 0;
  const wrongSlow = counts.wrong_slow ?? 0;
  const abandoned = counts.wrong_strategic_abandon ?? 0;
  const unanswered = counts.unanswered ?? 0;

  const wrong = wrongFast + wrongSlow;
  const correct = correctFast + correctSlow;
  const wrongRate = wrong / total;
  const correctRate = correct / total;
  const abandonRate = abandoned / total;
  const unansweredRate = unanswered / total;
  const correctFastRate = correctFast / total;

  const ratios = ctx.perAction
    .filter((a) => a.targetSeconds > 0)
    .map((a) => a.timeSpentSeconds / a.targetSeconds);
  const avgRatio =
    ratios.length === 0
      ? 1
      : ratios.reduce((s, r) => s + r, 0) / ratios.length;

  const topicConc = topicConcentration(ctx.perAction);
  const dominantClass = dominantWrongClassification(counts, wrong);
  const moduleArg = ctx.module ?? "m1";

  // Headline walk — first match wins.
  if (avgRatio < 0.7 && wrongRate > 0.4) {
    return {
      headlineKey: "fast_failing",
      headline:
        "You're moving too fast and accuracy is breaking down. Slow down meaningfully on the next session — the time target gives room to think.",
      takeaways: buildTakeaways({
        topicConc,
        wrong,
        avgRatio,
        dominantClass,
        avgTime: ratios,
        ctx,
      }),
      suggestion: suggestionForTopicTargeted(moduleArg, topicConc, "deliberate"),
    };
  }
  if (avgRatio < 0.7 && wrongRate >= 0.25 && wrongRate <= 0.4) {
    return {
      headlineKey: "fast_inaccurate",
      headline:
        "You moved fast but accuracy slipped — a few extra seconds on the harder items would likely change the answer.",
      takeaways: buildTakeaways({
        topicConc,
        wrong,
        avgRatio,
        dominantClass,
        avgTime: ratios,
        ctx,
      }),
      suggestion: suggestionForTopicTargeted(moduleArg, topicConc, "normal"),
    };
  }
  if (avgRatio > 1.3 && correctRate >= 0.7) {
    return {
      headlineKey: "slow_accurate",
      headline:
        "Accuracy held, but pacing dragged. The mock clock would catch up to a session like this.",
      takeaways: buildTakeaways({
        topicConc,
        wrong,
        avgRatio,
        dominantClass,
        avgTime: ratios,
        ctx,
      }),
      suggestion: {
        label: "Try the pacing trainer with 8 questions to rebuild rhythm",
        href: `/practice/pacing/start?module=${moduleArg}&count=8`,
      },
    };
  }
  if (abandonRate >= 0.2 && correctRate >= 0.5) {
    return {
      headlineKey: "abandoned_well",
      headline:
        "Good strategic-skip reflex on the hard items — your overall accuracy benefited from leaving the right ones alone.",
      takeaways: buildTakeaways({
        topicConc,
        wrong,
        avgRatio,
        dominantClass,
        avgTime: ratios,
        ctx,
      }),
      suggestion: suggestionForTopicTargeted(moduleArg, topicConc, "normal"),
    };
  }
  if (unansweredRate >= 0.25) {
    return {
      headlineKey: "time_ran_out",
      headline:
        "Time ran out on a chunk of the session. Try a shorter pacing-trainer set first to rebuild rhythm.",
      takeaways: buildTakeaways({
        topicConc,
        wrong,
        avgRatio,
        dominantClass,
        avgTime: ratios,
        ctx,
      }),
      suggestion: {
        label: "Try a 5-question warm-up",
        href: `/practice/pacing/start?module=${moduleArg}&count=5`,
      },
    };
  }
  if (correctFastRate >= 0.75) {
    return {
      headlineKey: "strong_session",
      headline: "You held the line on accuracy and pace.",
      takeaways: buildTakeaways({
        topicConc,
        wrong,
        avgRatio,
        dominantClass,
        avgTime: ratios,
        ctx,
      }),
      suggestion: {
        label: "You're ready for a full mock",
        href: `/mock/start?module=${moduleArg}`,
      },
    };
  }

  // Fallback: mixed headline, but takeaways still apply where they trigger.
  return {
    headlineKey: "mixed",
    headline: MIXED_HEADLINE,
    takeaways: buildTakeaways({
      topicConc,
      wrong,
      avgRatio,
      dominantClass,
      avgTime: ratios,
      ctx,
    }),
    suggestion: null,
  };
}

export const defaultInsightProvider: InsightProvider = generateInsight;

// ── helpers ────────────────────────────────────────────────────────────────

function countByClassification(
  actions: SessionActionForInsight[],
): Partial<Record<OutcomeClassification, number>> {
  const out: Partial<Record<OutcomeClassification, number>> = {};
  for (const a of actions) {
    out[a.classification] = (out[a.classification] ?? 0) + 1;
  }
  return out;
}

type TopicConcentration = {
  groupSlug: string;
  groupName: string;
  count: number;
  totalWrong: number;
} | null;

/**
 * Group "wrong" actions by their level-1 topic group. Returns the dominant
 * group ONLY when min-sample (≥5 wrong actions) AND ≥30% concentration are
 * both met. Null otherwise — callers should fall back to non-topic copy.
 */
function topicConcentration(
  actions: SessionActionForInsight[],
): TopicConcentration {
  const wrongClasses: OutcomeClassification[] = [
    "wrong_fast",
    "wrong_slow",
    "wrong_strategic_abandon",
    "unanswered",
  ];
  const wrong = actions.filter((a) =>
    wrongClasses.includes(a.classification),
  );
  if (wrong.length < 5) return null;

  const counts = new Map<string, { name: string; n: number }>();
  for (const a of wrong) {
    if (!a.primaryTopicGroupSlug || !a.primaryTopicGroupName) continue;
    const cur = counts.get(a.primaryTopicGroupSlug) ?? {
      name: a.primaryTopicGroupName,
      n: 0,
    };
    cur.n += 1;
    counts.set(a.primaryTopicGroupSlug, cur);
  }
  let topSlug = "";
  let topData = { name: "", n: 0 };
  for (const [slug, data] of counts) {
    if (data.n > topData.n) {
      topSlug = slug;
      topData = data;
    }
  }
  if (topData.n === 0) return null;
  if (topData.n / wrong.length < 0.3) return null;
  return {
    groupSlug: topSlug,
    groupName: topData.name,
    count: topData.n,
    totalWrong: wrong.length,
  };
}

function dominantWrongClassification(
  counts: Partial<Record<OutcomeClassification, number>>,
  totalWrong: number,
): { classification: OutcomeClassification; count: number } | null {
  if (totalWrong === 0) return null;
  const wrongClasses: OutcomeClassification[] = [
    "wrong_fast",
    "wrong_slow",
    "wrong_strategic_abandon",
    "unanswered",
  ];
  let top: { classification: OutcomeClassification; count: number } | null =
    null;
  for (const c of wrongClasses) {
    const n = counts[c] ?? 0;
    if (n === 0) continue;
    if (!top || n > top.count) top = { classification: c, count: n };
  }
  if (!top) return null;
  if (top.count / totalWrong < 0.5) return null;
  return top;
}

function buildTakeaways(args: {
  topicConc: TopicConcentration;
  wrong: number;
  avgRatio: number;
  dominantClass: { classification: OutcomeClassification; count: number } | null;
  avgTime: number[];
  ctx: SessionContext;
}): string[] {
  const out: string[] = [];

  if (args.topicConc) {
    out.push(
      `${args.topicConc.count} of ${args.topicConc.totalWrong} wrong answers were on ${args.topicConc.groupName}.`,
    );
  }

  if (args.avgRatio < 0.7 || args.avgRatio > 1.3) {
    const avgTime = avgTimeSeconds(args.ctx.perAction);
    const avgTarget = avgTargetSeconds(args.ctx.perAction);
    if (avgTime !== null && avgTarget !== null) {
      out.push(
        `Average time was ${avgTime}s vs target ${avgTarget}s.`,
      );
    }
  }

  if (args.dominantClass) {
    out.push(
      `${args.dominantClass.count} of ${args.wrong} wrong answers were ${CLASSIFICATION_LABEL[args.dominantClass.classification]}.`,
    );
  }

  return out.slice(0, 3);
}

function avgTimeSeconds(actions: SessionActionForInsight[]): number | null {
  if (actions.length === 0) return null;
  const sum = actions.reduce((s, a) => s + a.timeSpentSeconds, 0);
  return Math.round(sum / actions.length);
}

function avgTargetSeconds(actions: SessionActionForInsight[]): number | null {
  const withTarget = actions.filter((a) => a.targetSeconds > 0);
  if (withTarget.length === 0) return null;
  const sum = withTarget.reduce((s, a) => s + a.targetSeconds, 0);
  return Math.round(sum / withTarget.length);
}

function suggestionForTopicTargeted(
  module: Module | string,
  topicConc: TopicConcentration,
  pace: "deliberate" | "normal",
): { label: string; href: string } {
  if (topicConc) {
    const label =
      pace === "deliberate"
        ? `Try a 10-question practice set on ${topicConc.groupName} at a deliberate pace`
        : `Try a 10-question practice set on ${topicConc.groupName}`;
    return {
      label,
      href: `/practice/pacing/start?module=${module}&topic_group=${topicConc.groupSlug}&count=10`,
    };
  }
  // No concentrated topic — generic practice set.
  const label =
    pace === "deliberate"
      ? "Try a 10-question practice set at a deliberate pace"
      : "Try a 10-question practice set";
  return {
    label,
    href: `/practice/pacing/start?module=${module}&count=10`,
  };
}

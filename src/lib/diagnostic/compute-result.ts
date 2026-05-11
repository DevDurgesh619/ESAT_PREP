// Pure: turn the 12 Action rows of a diagnostic session into a
// DiagnosticResult per spec §2.17 + §11.
//
// Score model (v2.1 spec correction candidate — see decisions log 2026-05-11):
//   weight(item) = DIFFICULTY_WEIGHTS  (shared with Stage F readiness)
//   score_module = sum(weight(item) for correctly-answered items)
//                  / sum(weight(item) for all items in module)
//
// 1–9 mapping: linear via lib/readiness/calibration.rawToCenter (shared
// with Stage F's rolling-30d readiness so diagnostic and dashboard agree).
//
// Range framing (spec §9): every per-module display is center ± diagnostic
// band with an explicit confidence label and sample-size N rendered in
// the result page.
import type { DiagnosticResult } from "@/db/schema/diagnostic";
import { DIFFICULTY_WEIGHTS } from "@/lib/readiness/weights";
import { rawToCenter } from "@/lib/readiness/calibration";

export type ResultActionInput = {
  module: string;
  difficultyBand: "easy" | "medium" | "hard" | "unrated";
  outcomeClassification: string; // OutcomeClassification enum
  timeSpentSeconds: number;
  targetSeconds: number;
  primaryTopicLevel1Slug: string | null;
  primaryTopicLevel1Name: string | null;
};

function isCorrect(cls: string): boolean {
  return cls === "correct_fast" || cls === "correct_slow";
}

function isWrongOrSlow(cls: string): boolean {
  return (
    cls === "wrong_fast" ||
    cls === "wrong_slow" ||
    cls === "wrong_strategic_abandon" ||
    cls === "correct_slow"
  );
}

/**
 * Diagnostic confidence thresholds. With only ~3 questions per module,
 * even the most generous mapping returns 'low' for every module. Spec
 * §9.1's n<20/20–49/≥50 thresholds apply to rolling-30d readiness (Stage F),
 * not the diagnostic.
 */
export function confidenceForN(n: number): "low" | "medium" | "high" {
  if (n < 4) return "low";
  if (n <= 8) return "medium";
  return "high";
}

/**
 * Diagnostic range: half-width is wider than Stage F's tightest band because
 * a single-session estimate is inherently noisier than a 30-day aggregate.
 * Hardcoded 1.0 half-width — clamped to [1.0, 9.0]. Tune post-pilot.
 */
function diagnosticRange(center: number): { low: number; high: number } {
  return {
    low: Math.max(1.0, Math.round((center - 1.0) * 10) / 10),
    high: Math.min(9.0, Math.round((center + 1.0) * 10) / 10),
  };
}

export function computeDiagnosticResult(
  actions: ResultActionInput[],
): DiagnosticResult {
  // Group by module.
  const byModule: Record<string, ResultActionInput[]> = {};
  for (const a of actions) {
    if (!byModule[a.module]) byModule[a.module] = [];
    byModule[a.module]!.push(a);
  }
  const modules = Object.keys(byModule).sort();

  const perModuleRange: DiagnosticResult["per_module_estimated_range"] = {};
  const perModuleConfidence: DiagnosticResult["per_module_confidence"] = {};
  const perModuleMid: Record<string, number> = {};

  for (const m of modules) {
    const items = byModule[m]!;
    let totalWeight = 0;
    let correctWeight = 0;
    for (const a of items) {
      const w = DIFFICULTY_WEIGHTS[a.difficultyBand];
      totalWeight += w;
      if (isCorrect(a.outcomeClassification)) correctWeight += w;
    }
    const score = totalWeight === 0 ? 0 : correctWeight / totalWeight;
    const center = rawToCenter(score);
    perModuleRange[m] = diagnosticRange(center);
    perModuleConfidence[m] = confidenceForN(items.length);
    perModuleMid[m] = center;
  }

  // Weakest / strongest by mid; ties → first alphabetically.
  let weakest = modules[0] ?? "";
  let strongest = modules[0] ?? "";
  for (const m of modules) {
    if (perModuleMid[m]! < perModuleMid[weakest]!) weakest = m;
    if (perModuleMid[m]! > perModuleMid[strongest]!) strongest = m;
  }

  // Recommended focus: top-3 level-1 topic group names from wrong/slow actions.
  const focusCounts: Record<string, number> = {};
  for (const a of actions) {
    if (!isWrongOrSlow(a.outcomeClassification)) continue;
    const key = a.primaryTopicLevel1Name ?? a.primaryTopicLevel1Slug;
    if (!key) continue;
    focusCounts[key] = (focusCounts[key] ?? 0) + 1;
  }
  const focusTopics = Object.entries(focusCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => k);

  // Pacing: median(time / target) across all items.
  const ratios = actions
    .filter((a) => a.targetSeconds > 0)
    .map((a) => a.timeSpentSeconds / a.targetSeconds)
    .sort((a, b) => a - b);
  const median =
    ratios.length === 0
      ? 1
      : ratios.length % 2 === 1
        ? ratios[Math.floor(ratios.length / 2)]!
        : (ratios[ratios.length / 2 - 1]! + ratios[ratios.length / 2]!) / 2;
  const pacing: DiagnosticResult["pacing_summary"] =
    median < 0.8 ? "comfortable" : median <= 1.0 ? "tight" : "over_target";

  return {
    modules_assessed: modules,
    per_module_estimated_range: perModuleRange,
    per_module_confidence: perModuleConfidence,
    weakest_module: weakest,
    strongest_module: strongest,
    recommended_focus_topics: focusTopics,
    pacing_summary: pacing,
  };
}

/**
 * Spec §9 — explicit-evidence result string. Required form for any per-module
 * range surfaced in the results page so the sample size and confidence are
 * never elidable. The diagnostic results page composes this string.
 */
export function formatModuleRangeCopy(
  module: string,
  n: number,
  range: { low: number; high: number },
  confidence: "low" | "medium" | "high",
): string {
  const conf =
    confidence === "low"
      ? "low confidence — this estimate widens with more practice"
      : confidence === "medium"
        ? "medium confidence"
        : "high confidence";
  return `Based on ${n} question${n === 1 ? "" : "s"}, your ${module} readiness range is ${range.low}–${range.high} (${conf}).`;
}

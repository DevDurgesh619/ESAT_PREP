// Pure: per-module readiness from a list of Action rows + item metadata.
//
// Implements spec §9.1 with the v2.1-candidate difficulty-weighting amendment:
//
//   raw_score(module) =   sum( weight(item) × value(action) )
//                       / sum( weight(item) )                  // over the 30-day window
//
//   value(correct_fast) = 1.0
//   value(correct_slow) = 0.7
//   value(anything else) = 0
//   weight = DIFFICULTY_WEIGHTS
//
//   center = rawToCenter(raw_score)                           // linear, shared with diagnostic
//   confidence band per §9.1:
//     n < 20         → ±0.7 (low)
//     20 ≤ n < 50    → ±0.4 (medium)
//     n ≥ 50         → ±0.2 (high)
//
//   range = [max(1.0, center - band), min(9.0, center + band)]
//
// When n=0, every field is null. The dashboard UI handles the "No data yet" case.
import type { Module } from "@/db/enums";
import { DIFFICULTY_WEIGHTS, type DifficultyBand } from "./weights";
import { rawToCenter } from "./calibration";
import type { ReadinessProjection } from "./project-readiness";

export type ReadinessInput = {
  module: Module;
  difficultyBand: DifficultyBand;
  outcomeClassification: string;
};

export type ReadinessResult = {
  module: Module;
  sampleSize: number;
  rawScore: number | null;
  centerScore: number | null;
  range: { low: number; high: number } | null;
  confidence: "low" | "medium" | "high" | null;
  // Stage G.1 — optional forward projection. Populated by loadReadinessForUser
  // when enough action history exists; consumers must tolerate null/undefined.
  projection?: ReadinessProjection | null;
};

function valueFor(cls: string): number {
  if (cls === "correct_fast") return 1.0;
  if (cls === "correct_slow") return 0.7;
  return 0;
}

export function confidenceBandForN(n: number): { band: number; label: "low" | "medium" | "high" } {
  if (n < 20) return { band: 0.7, label: "low" };
  if (n < 50) return { band: 0.4, label: "medium" };
  return { band: 0.2, label: "high" };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Compute readiness for one module from a list of that module's actions.
 * Pure; caller is responsible for filtering by module + 30-day window.
 */
export function computeReadinessForModule(
  module: Module,
  actions: ReadinessInput[],
): ReadinessResult {
  if (actions.length === 0) {
    return {
      module,
      sampleSize: 0,
      rawScore: null,
      centerScore: null,
      range: null,
      confidence: null,
    };
  }
  let totalWeight = 0;
  let weightedValue = 0;
  for (const a of actions) {
    const w = DIFFICULTY_WEIGHTS[a.difficultyBand];
    totalWeight += w;
    weightedValue += w * valueFor(a.outcomeClassification);
  }
  const rawScore = totalWeight === 0 ? 0 : weightedValue / totalWeight;
  const centerScore = rawToCenter(rawScore);
  const { band, label } = confidenceBandForN(actions.length);
  const range = {
    low: round1(Math.max(1.0, centerScore - band)),
    high: round1(Math.min(9.0, centerScore + band)),
  };
  return {
    module,
    sampleSize: actions.length,
    rawScore,
    centerScore: round1(centerScore),
    range,
    confidence: label,
  };
}

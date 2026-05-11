import { describe, it, expect } from "vitest";
import {
  computeDiagnosticResult,
  confidenceForN,
  formatModuleRangeCopy,
  type ResultActionInput,
} from "./compute-result";

function a(
  module: string,
  band: ResultActionInput["difficultyBand"],
  cls: string,
  topic = "alg",
  time = 60,
  target = 60,
): ResultActionInput {
  return {
    module,
    difficultyBand: band,
    outcomeClassification: cls,
    timeSpentSeconds: time,
    targetSeconds: target,
    primaryTopicLevel1Slug: topic,
    primaryTopicLevel1Name: topic,
  };
}

// scoreToBand was removed in Stage F — the diagnostic now uses the shared
// linear `rawToCenter` from lib/readiness/calibration. See calibration.test.ts
// for the full edge-case coverage of the mapping function.

describe("confidenceForN", () => {
  it("n<4 → low", () => expect(confidenceForN(3)).toBe("low"));
  it("4..8 → medium", () => {
    expect(confidenceForN(4)).toBe("medium");
    expect(confidenceForN(8)).toBe("medium");
  });
  it("n>8 → high", () => expect(confidenceForN(9)).toBe("high"));
});

describe("computeDiagnosticResult", () => {
  it("difficulty-weighted: all-easy-correct centers higher on the scale than mostly-wrong-hard", () => {
    const allEasy = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"),
    ]);
    // 3 easy items, all correct → weighted ratio = 1.0 → linear center ~8.07.
    // Diagnostic ±1.0 half-width → range ~ {7.1, 9.0} (clamped to 9 ceiling).
    const re = allEasy.per_module_estimated_range.m1!;
    expect(re.low).toBeGreaterThan(7.0);
    expect(re.high).toBe(9.0);

    const mixedWrongHard = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "hard", "wrong_fast"),
      a("m1", "hard", "wrong_fast"),
    ]);
    // weighted ratio = 1 / (1 + 3 + 3) ≈ 0.143 → linear center ≈ 1.95 → range [1.0, 2.95].
    const r = mixedWrongHard.per_module_estimated_range.m1!;
    expect(r.low).toBe(1.0);
    expect(r.high).toBeGreaterThan(2.5);
    expect(r.high).toBeLessThan(3.5);
    expect(re.low).toBeGreaterThan(r.high);
  });

  it("low confidence when sample size is small", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "wrong_fast"),
      a("m1", "medium", "correct_fast"),
    ]);
    expect(r.per_module_confidence.m1).toBe("low");
  });

  it("identifies weakest and strongest modules", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"), // m1 perfect
      a("m2", "easy", "wrong_fast"),
      a("m2", "easy", "wrong_fast"),
      a("m2", "easy", "wrong_fast"), // m2 zero
    ]);
    expect(r.strongest_module).toBe("m1");
    expect(r.weakest_module).toBe("m2");
  });

  it("recommends focus topics from wrong/slow questions, deduped, top 3", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "wrong_fast", "algebra"),
      a("m1", "easy", "wrong_fast", "algebra"),
      a("m1", "easy", "wrong_slow", "calculus"),
      a("m1", "easy", "correct_slow", "geometry"), // correct_slow → counts as needing focus
      a("m1", "easy", "correct_fast", "algebra"), // correct_fast → does not count
    ]);
    expect(r.recommended_focus_topics).toEqual(["algebra", "calculus", "geometry"]);
  });

  it("pacing_summary: comfortable when median ratio < 0.8", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "correct_fast", "x", 30, 60),
      a("m1", "easy", "correct_fast", "x", 30, 60),
      a("m1", "easy", "correct_fast", "x", 30, 60),
    ]);
    expect(r.pacing_summary).toBe("comfortable");
  });

  it("pacing_summary: tight when median ratio in [0.8, 1.0]", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "correct_fast", "x", 50, 60),
      a("m1", "easy", "correct_fast", "x", 55, 60),
      a("m1", "easy", "correct_fast", "x", 60, 60),
    ]);
    expect(r.pacing_summary).toBe("tight");
  });

  it("pacing_summary: over_target when median ratio > 1.0", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "correct_fast", "x", 90, 60),
      a("m1", "easy", "correct_fast", "x", 100, 60),
      a("m1", "easy", "correct_fast", "x", 120, 60),
    ]);
    expect(r.pacing_summary).toBe("over_target");
  });
});

describe("formatModuleRangeCopy (spec §9 explicit-evidence shape)", () => {
  it("includes sample size N and confidence label, never bare score", () => {
    const s = formatModuleRangeCopy("m1", 4, { low: 5, high: 7 }, "low");
    expect(s).toContain("4 questions");
    expect(s).toContain("m1 readiness range is 5–7");
    expect(s).toContain("low confidence");
    expect(s).toContain("widens with more practice");
  });

  it("singularizes for n=1", () => {
    const s = formatModuleRangeCopy("m1", 1, { low: 4, high: 6 }, "low");
    expect(s).toContain("1 question");
    expect(s).not.toContain("1 questions");
  });

  it("medium confidence omits the widens-disclaimer", () => {
    const s = formatModuleRangeCopy("m2", 6, { low: 5, high: 7 }, "medium");
    expect(s).toContain("medium confidence");
    expect(s).not.toContain("widens with more practice");
  });
});

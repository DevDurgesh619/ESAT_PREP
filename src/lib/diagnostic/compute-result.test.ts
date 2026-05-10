import { describe, it, expect } from "vitest";
import {
  computeDiagnosticResult,
  scoreToBand,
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

describe("scoreToBand", () => {
  it("buckets 0 → 2-4", () => expect(scoreToBand(0)).toEqual({ low: 2, high: 4 }));
  it("0.4 → 3-5", () => expect(scoreToBand(0.4)).toEqual({ low: 3, high: 5 }));
  it("0.6 → 4-6", () => expect(scoreToBand(0.6)).toEqual({ low: 4, high: 6 }));
  it("0.8 → 5-7", () => expect(scoreToBand(0.8)).toEqual({ low: 5, high: 7 }));
  it("0.95 → 6-8", () => expect(scoreToBand(0.95)).toEqual({ low: 6, high: 8 }));
});

describe("confidenceForN", () => {
  it("n<4 → low", () => expect(confidenceForN(3)).toBe("low"));
  it("4..8 → medium", () => {
    expect(confidenceForN(4)).toBe("medium");
    expect(confidenceForN(8)).toBe("medium");
  });
  it("n>8 → high", () => expect(confidenceForN(9)).toBe("high"));
});

describe("computeDiagnosticResult", () => {
  it("difficulty-weighted: all-hard correct beats all-easy correct", () => {
    const allEasy = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"),
    ]);
    // 3 easy items, all correct → 3/3 weight = 1.0 → 6-8 band
    expect(allEasy.per_module_estimated_range.m1).toEqual({ low: 6, high: 8 });

    const mixedWrongHard = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "hard", "wrong_fast"),
      a("m1", "hard", "wrong_fast"),
    ]);
    // 1 + 3 + 3 = 7 weight; correct = 1 → 1/7 ≈ 0.14 → 2-4 band
    expect(mixedWrongHard.per_module_estimated_range.m1).toEqual({ low: 2, high: 4 });
  });

  it("low confidence when sample size is small", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "wrong_fast"),
      a("m1", "medium", "correct_fast"),
    ]);
    expect(r.per_module_confidence.m1).toBe("low");
  });

  it("identifies weakest and strongest modules by mid-range", () => {
    const r = computeDiagnosticResult([
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"),
      a("m1", "easy", "correct_fast"), // m1 perfect → 6-8 (mid 7)
      a("m2", "easy", "wrong_fast"),
      a("m2", "easy", "wrong_fast"),
      a("m2", "easy", "wrong_fast"), // m2 zero → 2-4 (mid 3)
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

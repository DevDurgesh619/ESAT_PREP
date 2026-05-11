import { describe, it, expect } from "vitest";
import {
  computeReadinessForModule,
  confidenceBandForN,
  type ReadinessInput,
} from "./compute-readiness";

function a(
  band: ReadinessInput["difficultyBand"],
  cls: string,
): ReadinessInput {
  return { module: "m1", difficultyBand: band, outcomeClassification: cls };
}

function repeat<T>(item: T, n: number): T[] {
  return Array.from({ length: n }, () => item);
}

describe("confidenceBandForN (spec §9.1 thresholds)", () => {
  it("n=0 → low (caller should treat as no-data, but band defaults to low)", () => {
    expect(confidenceBandForN(0)).toEqual({ band: 0.7, label: "low" });
  });
  it("n=1 → low ±0.7", () => {
    expect(confidenceBandForN(1)).toEqual({ band: 0.7, label: "low" });
  });
  it("n=19 (just under threshold) → low", () => {
    expect(confidenceBandForN(19)).toEqual({ band: 0.7, label: "low" });
  });
  it("n=20 (at threshold) → medium ±0.4", () => {
    expect(confidenceBandForN(20)).toEqual({ band: 0.4, label: "medium" });
  });
  it("n=49 → medium", () => {
    expect(confidenceBandForN(49)).toEqual({ band: 0.4, label: "medium" });
  });
  it("n=50 (at threshold) → high ±0.2", () => {
    expect(confidenceBandForN(50)).toEqual({ band: 0.2, label: "high" });
  });
  it("n=1000 → high", () => {
    expect(confidenceBandForN(1000)).toEqual({ band: 0.2, label: "high" });
  });
});

describe("computeReadinessForModule", () => {
  it("returns nulls when n=0 (no data yet)", () => {
    const r = computeReadinessForModule("m1", []);
    expect(r.sampleSize).toBe(0);
    expect(r.rawScore).toBeNull();
    expect(r.centerScore).toBeNull();
    expect(r.range).toBeNull();
    expect(r.confidence).toBeNull();
  });

  it("at threshold n=20, confidence flips from low to medium and band tightens", () => {
    // Same correctness pattern at n=19 (low ±0.7) and n=20 (medium ±0.4).
    const at19 = computeReadinessForModule("m1", repeat(a("easy", "correct_fast"), 19));
    const at20 = computeReadinessForModule("m1", repeat(a("easy", "correct_fast"), 20));
    expect(at19.confidence).toBe("low");
    expect(at20.confidence).toBe("medium");
    // Center should be the same (same correctness ratio); range narrows.
    expect(at20.centerScore).toBe(at19.centerScore);
    expect(at20.range!.high - at20.range!.low).toBeLessThan(
      at19.range!.high - at19.range!.low,
    );
  });

  it("at threshold n=50, confidence flips to high and band tightens further", () => {
    const at49 = computeReadinessForModule("m1", repeat(a("easy", "correct_fast"), 49));
    const at50 = computeReadinessForModule("m1", repeat(a("easy", "correct_fast"), 50));
    expect(at49.confidence).toBe("medium");
    expect(at50.confidence).toBe("high");
    expect(at50.range!.high - at50.range!.low).toBeLessThan(
      at49.range!.high - at49.range!.low,
    );
  });

  it("difficulty-weighted: all-hard correct centers higher than all-easy correct only at low raw — at perfect both clamp", () => {
    // Both should hit ~the ceiling (linear extrapolation past anchor).
    const allHardCorrect = computeReadinessForModule(
      "m1",
      repeat(a("hard", "correct_fast"), 10),
    );
    const allEasyCorrect = computeReadinessForModule(
      "m1",
      repeat(a("easy", "correct_fast"), 10),
    );
    expect(allHardCorrect.rawScore).toBe(1.0);
    expect(allEasyCorrect.rawScore).toBe(1.0);
    // Both center identically at ~8.07.
    expect(allHardCorrect.centerScore).toBe(allEasyCorrect.centerScore);
  });

  it("difficulty-weighted: mostly-correct-on-hard outscores mostly-correct-on-easy when wrongs are mixed in", () => {
    // 5 easy correct + 5 easy wrong → weighted ratio 5/10 = 0.5
    const mixedEasy = computeReadinessForModule(
      "m1",
      [
        ...repeat(a("easy", "correct_fast"), 5),
        ...repeat(a("easy", "wrong_fast"), 5),
      ],
    );
    // 5 hard correct + 5 easy wrong → weighted ratio (5*3) / (5*3 + 5*1) = 15/20 = 0.75
    const mixedHard = computeReadinessForModule(
      "m1",
      [
        ...repeat(a("hard", "correct_fast"), 5),
        ...repeat(a("easy", "wrong_fast"), 5),
      ],
    );
    expect(mixedHard.rawScore).toBeGreaterThan(mixedEasy.rawScore!);
    expect(mixedHard.centerScore!).toBeGreaterThan(mixedEasy.centerScore!);
  });

  it("correct_slow contributes 0.7 vs correct_fast 1.0", () => {
    const allFast = computeReadinessForModule(
      "m1",
      repeat(a("medium", "correct_fast"), 20),
    );
    const allSlow = computeReadinessForModule(
      "m1",
      repeat(a("medium", "correct_slow"), 20),
    );
    expect(allFast.rawScore).toBe(1.0);
    expect(allSlow.rawScore).toBeCloseTo(0.7, 5);
    expect(allFast.centerScore!).toBeGreaterThan(allSlow.centerScore!);
  });

  it("range stays within [1.0, 9.0]", () => {
    const allWrong = computeReadinessForModule(
      "m1",
      repeat(a("hard", "wrong_fast"), 20),
    );
    expect(allWrong.range!.low).toBeGreaterThanOrEqual(1.0);
    expect(allWrong.range!.high).toBeLessThanOrEqual(9.0);

    const allRight = computeReadinessForModule(
      "m1",
      repeat(a("hard", "correct_fast"), 100),
    );
    // n=100 → ±0.2 band; center at raw=1.0 is ~8.07 → high ~8.3 (below 9.0 cap).
    expect(allRight.range!.high).toBeLessThanOrEqual(9.0);
    expect(allRight.range!.high).toBeGreaterThan(8.0);
  });
});

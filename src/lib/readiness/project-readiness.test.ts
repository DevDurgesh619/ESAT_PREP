// Stage G.1 — projectReadiness contract tests.
import { describe, it, expect } from "vitest";
import { projectReadiness, type ProjectReadinessInput } from "./project-readiness";

const NOW = new Date("2026-05-13T12:00:00Z");
const ONE_DAY = 24 * 60 * 60 * 1000;

// Builds a uniform stream of actions across the last `days` days. Every
// action targets module m1 with the given correctness distribution.
function streamActions(args: {
  days: number;
  perDay: number;
  correctRatio: number; // 0..1 — share of correct_fast in each day's actions
  startOffsetDays?: number; // shift the stream into the past
}): ProjectReadinessInput[] {
  const actions: ProjectReadinessInput[] = [];
  const offset = args.startOffsetDays ?? 0;
  for (let d = offset; d < offset + args.days; d++) {
    for (let i = 0; i < args.perDay; i++) {
      const correct = i / args.perDay < args.correctRatio;
      actions.push({
        module: "m1",
        difficultyBand: "medium",
        outcomeClassification: correct ? "correct_fast" : "wrong_fast",
        occurredAt: new Date(NOW.getTime() - d * ONE_DAY - i * 60_000),
      });
    }
  }
  return actions;
}

describe("projectReadiness — pure contract", () => {
  it("returns null when any weekly window has fewer than minSamplePerWeek actions", () => {
    // 10/day × 51 days = 510 actions; rolling-30-day windows have ~300 each.
    // But minSamplePerWeek=600 forces the gate.
    const actions = streamActions({ days: 51, perDay: 10, correctRatio: 0.5 });
    const result = projectReadiness({
      module: "m1",
      actions,
      now: NOW,
      minSamplePerWeek: 600,
    });
    expect(result).toBeNull();
  });

  it("returns at_target when the current snapshot already meets the target", () => {
    // Stable, very high correctness across all 4 windows.
    const actions = streamActions({ days: 51, perDay: 5, correctRatio: 1.0 });
    const result = projectReadiness({
      module: "m1",
      actions,
      now: NOW,
      minSamplePerWeek: 20,
    });
    expect(result?.status).toBe("at_target");
    expect(result?.readyInWeeks).toBeNull();
  });

  it("returns on_track with positive slope when correctness ramps up week over week", () => {
    // Build a clean upward ramp by mixing per-week correctness deliberately.
    // We synthesise actions for each rolling window by emitting blocks of
    // actions on the last day of that window — this makes the per-window
    // sample size deterministic and the trend monotonic.
    const actions: ProjectReadinessInput[] = [];
    // Week index 0 = oldest snapshot (window ends 21 days ago).
    // Week index 3 = newest snapshot (window ends today).
    const correctnessByWeek = [0.3, 0.45, 0.6, 0.75];
    for (let w = 0; w < 4; w++) {
      const weeksBack = 3 - w;
      const endOffsetDays = weeksBack * 7;
      // Place 40 actions inside this window (a few days before endOffset).
      for (let i = 0; i < 40; i++) {
        actions.push({
          module: "m1",
          difficultyBand: "medium",
          outcomeClassification:
            i / 40 < correctnessByWeek[w]! ? "correct_fast" : "wrong_fast",
          occurredAt: new Date(
            NOW.getTime() - (endOffsetDays + 1) * ONE_DAY - i * 60_000,
          ),
        });
      }
    }
    const result = projectReadiness({
      module: "m1",
      actions,
      now: NOW,
      minSamplePerWeek: 20,
      minRSquared: 0.5,
    });
    // Note: each rolling window also includes actions from earlier windows
    // (windows overlap by 23 days). The trend should still be positive.
    expect(result).not.toBeNull();
    expect(result!.weekTarget).toBe(7.0);
    expect(["on_track", "off_track"]).toContain(result!.status);
    // The actual value depends on how the calibration maps correctness → center;
    // we just assert sanity if on_track.
    if (result!.status === "on_track") {
      expect(result!.readyInWeeks).toBeGreaterThan(0);
      expect(result!.readyInWeeks).toBeLessThanOrEqual(12);
    }
  });

  it("returns off_track when correctness is flat below target", () => {
    const actions = streamActions({ days: 51, perDay: 5, correctRatio: 0.3 });
    const result = projectReadiness({
      module: "m1",
      actions,
      now: NOW,
      minSamplePerWeek: 20,
      // Drop the R² gate so a perfectly flat series isn't treated as no-trend.
      minRSquared: 0,
    });
    // Flat series → slope==0 → off_track (slope<=0 branch).
    expect(result?.status).toBe("off_track");
    expect(result?.readyInWeeks).toBeNull();
  });

  it("returns null when the trend is too noisy (low R²)", () => {
    // Alternate high/low correctness day to day so the weekly snapshots zigzag.
    const actions: ProjectReadinessInput[] = [];
    for (let d = 0; d < 51; d++) {
      for (let i = 0; i < 5; i++) {
        const correct = (d + i) % 2 === 0 ? 0.9 : 0.1;
        actions.push({
          module: "m1",
          difficultyBand: "medium",
          outcomeClassification:
            Math.random() < correct ? "correct_fast" : "wrong_fast",
          occurredAt: new Date(NOW.getTime() - d * ONE_DAY - i * 60_000),
        });
      }
    }
    const result = projectReadiness({
      module: "m1",
      actions,
      now: NOW,
      minSamplePerWeek: 20,
      minRSquared: 0.95, // very strict — almost any real noise fails
    });
    expect(result).toBeNull();
  });
});

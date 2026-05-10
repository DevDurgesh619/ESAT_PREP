import { describe, it, expect } from "vitest";
import { computeTimeRemaining, isExpired, MOCK_TOTAL_TIME_SECONDS } from "./time-remaining";

describe("computeTimeRemaining", () => {
  it("returns the full total when no time has elapsed", () => {
    const t0 = new Date("2026-05-10T12:00:00Z");
    expect(computeTimeRemaining(t0.toISOString(), 2400, t0)).toBe(2400);
  });

  it("decrements 1:1 with wall clock", () => {
    const t0 = new Date("2026-05-10T12:00:00Z");
    const t30 = new Date(t0.getTime() + 30_000);
    expect(computeTimeRemaining(t0.toISOString(), 2400, t30)).toBe(2370);
  });

  it("clamps at zero (never negative)", () => {
    const t0 = new Date("2026-05-10T12:00:00Z");
    const t1h = new Date(t0.getTime() + 3_600_000); // 60 min after a 40-min total
    expect(computeTimeRemaining(t0.toISOString(), MOCK_TOTAL_TIME_SECONDS, t1h)).toBe(0);
  });

  it("treats clock-skew (now < started) as zero elapsed", () => {
    const t0 = new Date("2026-05-10T12:00:00Z");
    const before = new Date(t0.getTime() - 5000);
    expect(computeTimeRemaining(t0.toISOString(), 2400, before)).toBe(2400);
  });
});

describe("isExpired", () => {
  it("is false until time runs out", () => {
    const t0 = new Date("2026-05-10T12:00:00Z");
    expect(isExpired(t0.toISOString(), 60, new Date(t0.getTime() + 30_000))).toBe(false);
  });

  it("is true at exactly zero", () => {
    const t0 = new Date("2026-05-10T12:00:00Z");
    expect(isExpired(t0.toISOString(), 60, new Date(t0.getTime() + 60_000))).toBe(true);
  });

  it("is true past zero", () => {
    const t0 = new Date("2026-05-10T12:00:00Z");
    expect(isExpired(t0.toISOString(), 60, new Date(t0.getTime() + 90_000))).toBe(true);
  });
});

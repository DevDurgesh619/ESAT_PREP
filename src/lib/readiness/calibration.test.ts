import { describe, it, expect } from "vitest";
import { rawToCenter, CALIBRATION_ANCHORS } from "./calibration";

describe("rawToCenter", () => {
  it("returns the median anchor (4.5) at raw=0.50", () => {
    expect(rawToCenter(CALIBRATION_ANCHORS.medianRaw)).toBeCloseTo(
      CALIBRATION_ANCHORS.medianCenter,
      5,
    );
  });

  it("returns the 90th-percentile anchor (7.0) at raw=0.85", () => {
    expect(rawToCenter(CALIBRATION_ANCHORS.ninetiethRaw)).toBeCloseTo(
      CALIBRATION_ANCHORS.ninetiethCenter,
      5,
    );
  });

  it("interpolates continuously between anchors", () => {
    // halfway between 0.50 and 0.85 = 0.675 → center = 5.75
    expect(rawToCenter(0.675)).toBeCloseTo(5.75, 5);
  });

  it("is monotonic — higher raw → higher center", () => {
    const samples = [0.0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
    let prev = -Infinity;
    for (const r of samples) {
      const c = rawToCenter(r);
      expect(c).toBeGreaterThanOrEqual(prev);
      prev = c;
    }
  });

  it("clamps below the floor at raw=0.0", () => {
    expect(rawToCenter(0.0)).toBe(1.0);
  });

  it("clamps below the floor even for very negative raw (defensive)", () => {
    expect(rawToCenter(-1.0)).toBe(1.0);
  });

  it("does not clamp inside the valid raw range — raw=1.0 returns ~8.07 (extrapolation past the 90th-pct anchor)", () => {
    // Linear extrapolation: 4.5 + (1.0 - 0.5) * 7.142857 ≈ 8.07.
    // We deliberately don't bucket-clamp because that would mute the
    // signal for students who score above the 90th-percentile anchor.
    expect(rawToCenter(1.0)).toBeCloseTo(8.07, 1);
    expect(rawToCenter(1.0)).toBeLessThan(9.0);
  });

  it("clamps to the ceiling (9.0) only for raw beyond the linear extrapolation", () => {
    // The function reaches 9.0 at raw ≈ 1.13.
    expect(rawToCenter(1.13)).toBeCloseTo(9.0, 1);
    expect(rawToCenter(2.0)).toBe(9.0);
  });

  it("hits ~3.5 for raw≈0.36 (sanity — replaces Stage E's <0.30→3.5 bucket)", () => {
    expect(rawToCenter(0.36)).toBeCloseTo(3.5, 1);
  });
});

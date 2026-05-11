import { describe, it, expect } from "vitest";
import {
  applyJeeModulation,
  gateOpen,
  type JeeModulationProfile,
  type JeeOverlap,
} from "./jee-modulation";

const open: JeeModulationProfile = {
  parallelCurricula: ["jee_main"],
  jeePriority: "balanced",
  weeklyHoursAvailable: 5,
};

describe("gateOpen", () => {
  it("opens for jee_main + balanced + ≤5h", () => {
    expect(gateOpen(open)).toBe(true);
  });
  it("opens for jee_advanced too", () => {
    expect(gateOpen({ ...open, parallelCurricula: ["jee_advanced"] })).toBe(true);
  });
  it("closes when parallel_curricula lacks JEE", () => {
    expect(gateOpen({ ...open, parallelCurricula: [] })).toBe(false);
    expect(gateOpen({ ...open, parallelCurricula: ["a_level"] })).toBe(false);
  });
  it("closes when jeePriority is not 'balanced'", () => {
    expect(gateOpen({ ...open, jeePriority: "esat_first" })).toBe(false);
    expect(gateOpen({ ...open, jeePriority: "jee_first" })).toBe(false);
    expect(gateOpen({ ...open, jeePriority: "na" })).toBe(false);
  });
  it("closes when weeklyHoursAvailable > 5", () => {
    expect(gateOpen({ ...open, weeklyHoursAvailable: 6 })).toBe(false);
    expect(gateOpen({ ...open, weeklyHoursAvailable: 40 })).toBe(false);
  });
});

describe("applyJeeModulation", () => {
  it("gate open + overlap='full' → base * 0.7", () => {
    expect(applyJeeModulation(0.5, "full", open)).toBeCloseTo(0.35, 5);
  });
  it("gate open + overlap='none' → base * 1.3", () => {
    expect(applyJeeModulation(0.5, "none", open)).toBeCloseTo(0.65, 5);
  });
  it("gate open + overlap='partial' → unchanged", () => {
    expect(applyJeeModulation(0.5, "partial", open)).toBe(0.5);
  });
  it("gate open + overlap='na' → unchanged", () => {
    expect(applyJeeModulation(0.5, "na", open)).toBe(0.5);
  });
  it("gate closed → unchanged for all overlap values", () => {
    const closed = { ...open, jeePriority: "esat_first" as const };
    for (const o of ["full", "partial", "none", "na"] as JeeOverlap[]) {
      expect(applyJeeModulation(0.5, o, closed)).toBe(0.5);
    }
  });
  it("clamps to [0, 1] — high boost over 1.0", () => {
    expect(applyJeeModulation(0.9, "none", open)).toBe(1.0);
  });
  it("clamps to [0, 1] — low base never negative", () => {
    expect(applyJeeModulation(0.0, "full", open)).toBe(0.0);
  });
});

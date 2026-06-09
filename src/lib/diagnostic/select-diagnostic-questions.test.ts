import { describe, it, expect } from "vitest";
import {
  normalizeDiagnosticModules,
  DiagnosticModuleSelectionError,
} from "./select-diagnostic-questions";

describe("normalizeDiagnosticModules", () => {
  it("always includes m1 even when caller omits it", () => {
    expect(normalizeDiagnosticModules(["phys"])).toEqual(["m1", "phys"]);
    expect(normalizeDiagnosticModules([])).toEqual(["m1"]);
  });

  it("preserves picks alongside m1 in canonical order", () => {
    expect(normalizeDiagnosticModules(["m1", "m2", "phys"])).toEqual([
      "m1",
      "m2",
      "phys",
    ]);
    // Order in the input doesn't matter — output follows MODULES order.
    expect(normalizeDiagnosticModules(["phys", "m2"])).toEqual([
      "m1",
      "m2",
      "phys",
    ]);
  });

  it("dedupes repeated picks", () => {
    expect(normalizeDiagnosticModules(["phys", "phys", "m2"])).toEqual([
      "m1",
      "m2",
      "phys",
    ]);
  });

  it("rejects picks of more than 2 extras", () => {
    expect(() =>
      normalizeDiagnosticModules(["m2", "bio", "chem"]),
    ).toThrowError(DiagnosticModuleSelectionError);
    expect(() =>
      normalizeDiagnosticModules(["m1", "m2", "bio", "phys"]),
    ).toThrowError(DiagnosticModuleSelectionError);
  });

  it("rejects unknown module strings", () => {
    expect(() => normalizeDiagnosticModules(["xyz"])).toThrowError(
      DiagnosticModuleSelectionError,
    );
    expect(() => normalizeDiagnosticModules(["m1", "english"])).toThrowError(
      DiagnosticModuleSelectionError,
    );
  });

  it("rejects non-array inputs", () => {
    expect(() => normalizeDiagnosticModules("phys")).toThrowError(
      DiagnosticModuleSelectionError,
    );
    expect(() => normalizeDiagnosticModules(null)).toThrowError(
      DiagnosticModuleSelectionError,
    );
  });

  it("treats m1-only as valid (1-module diagnostic)", () => {
    expect(normalizeDiagnosticModules(["m1"])).toEqual(["m1"]);
  });
});

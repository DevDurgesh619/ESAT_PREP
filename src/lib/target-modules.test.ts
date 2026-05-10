import { describe, it, expect } from "vitest";
import {
  computeTargetModules,
  TargetModulesValidationError,
  type CourseRequirementsById,
} from "./target-modules";
import type { Module } from "@/db/enums";

// Build a CourseRequirement-shaped row with only the fields the function needs.
function req(
  id: string,
  required: Module[],
  choiceSets: Module[][] = [],
): CourseRequirementsById[string] {
  return {
    id,
    university: id.split(":")[0]! as "cambridge" | "imperial" | "ucl" | "oxford",
    ucasCourseCode: id.split(":")[1]!,
    courseName: id,
    requiredModules: required,
    choiceModuleSets: choiceSets,
    totalModulesRequired: required.length + choiceSets.length || 3,
    effectiveFrom: "oct_2024",
    effectiveTo: null,
    sourceUrl: "https://example.test",
    lastVerifiedAt: new Date(),
    notes: null,
  };
}

const REQS: CourseRequirementsById = {
  "cambridge:H100": req("cambridge:H100", ["m1", "m2", "phys"]),
  "cambridge:H810": req("cambridge:H810", ["m1"], [
    ["m2", "bio", "chem", "phys"],
    ["m2", "bio", "chem", "phys"],
  ]),
  "ucl:H600": req("ucl:H600", ["m1"], [
    ["m2", "phys", "chem", "bio"],
    ["m2", "phys", "chem", "bio"],
  ]),
  "imperial:H400": req("imperial:H400", ["m1", "m2", "phys"]),
  "oxford:B900": req("oxford:B900", ["m1"], [
    ["bio", "chem", "phys"],
    ["bio", "chem", "phys"],
  ]),
};

describe("computeTargetModules — happy paths", () => {
  it("Cambridge H100 (required-only): m1, m2, phys", () => {
    expect(computeTargetModules(["cambridge:H100"], [], REQS)).toEqual(["m1", "m2", "phys"]);
  });

  it("Cambridge H810 with choices [chem, phys]: m1 + chem + phys", () => {
    const result = computeTargetModules(
      ["cambridge:H810"],
      [{ course_id: "cambridge:H810", chosen_modules: ["chem", "phys"] }],
      REQS,
    );
    expect(result).toEqual(["m1", "chem", "phys"]);
  });

  it("UCL H600 with choices [m2, phys]: m1 + m2 + phys", () => {
    const result = computeTargetModules(
      ["ucl:H600"],
      [{ course_id: "ucl:H600", chosen_modules: ["m2", "phys"] }],
      REQS,
    );
    expect(result).toEqual(["m1", "m2", "phys"]);
  });

  it("Imperial H400 (required-only): m1, m2, phys", () => {
    expect(computeTargetModules(["imperial:H400"], [], REQS)).toEqual(["m1", "m2", "phys"]);
  });

  it("Oxford B900 with [bio, chem]: m1 + bio + chem", () => {
    const result = computeTargetModules(
      ["oxford:B900"],
      [{ course_id: "oxford:B900", chosen_modules: ["bio", "chem"] }],
      REQS,
    );
    expect(result).toEqual(["m1", "bio", "chem"]);
  });

  it("multiple courses union their modules", () => {
    const result = computeTargetModules(
      ["cambridge:H100", "imperial:H400"],
      [],
      REQS,
    );
    expect(result).toEqual(["m1", "m2", "phys"]);
  });

  it("returns modules in canonical order regardless of input order", () => {
    const result = computeTargetModules(
      ["oxford:B900"],
      [{ course_id: "oxford:B900", chosen_modules: ["chem", "bio"] }],
      REQS,
    );
    // Canonical order: m1, m2, bio, chem, phys → m1, bio, chem
    expect(result).toEqual(["m1", "bio", "chem"]);
  });
});

describe("computeTargetModules — edge cases pinned by Stage B plan", () => {
  it("empty target_course_ids returns ['m1'] (pure function permissive)", () => {
    expect(computeTargetModules([], [], REQS)).toEqual(["m1"]);
  });
});

describe("computeTargetModules — rejection cases", () => {
  it("rejects unknown course id", () => {
    expect(() =>
      computeTargetModules(["warwick:H600"], [], REQS),
    ).toThrow(TargetModulesValidationError);
  });

  it("rejects wrong number of choice picks", () => {
    expect(() =>
      computeTargetModules(
        ["cambridge:H810"],
        [{ course_id: "cambridge:H810", chosen_modules: ["chem"] }], // need 2
        REQS,
      ),
    ).toThrow(/2 module choice/);
  });

  it("rejects pick from wrong set", () => {
    // Oxford B900 sets are {bio, chem, phys} — m1 isn't allowed.
    expect(() =>
      computeTargetModules(
        ["oxford:B900"],
        [{ course_id: "oxford:B900", chosen_modules: ["m1", "bio"] as Module[] }],
        REQS,
      ),
    ).toThrow(/must be one of/);
  });

  it("rejects when selected_choice_modules entry missing for a choice course", () => {
    expect(() =>
      computeTargetModules(["cambridge:H810"], [], REQS),
    ).toThrow(/2 module choice/);
  });
});

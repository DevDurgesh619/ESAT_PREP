import { describe, it, expect } from "vitest";
import { coursesStepSchema, contextStepSchema } from "./schemas";

describe("coursesStepSchema", () => {
  it("accepts a valid courses payload", () => {
    const r = coursesStepSchema.safeParse({
      target_universities: ["imperial"],
      target_course_ids: ["imperial:H600"],
      selected_choice_modules: [],
    });
    expect(r.success).toBe(true);
  });

  it("rejects empty universities", () => {
    const r = coursesStepSchema.safeParse({
      target_universities: [],
      target_course_ids: ["imperial:H600"],
      selected_choice_modules: [],
    });
    expect(r.success).toBe(false);
  });

  it("rejects empty target_course_ids (configurator gate)", () => {
    const r = coursesStepSchema.safeParse({
      target_universities: ["imperial"],
      target_course_ids: [],
      selected_choice_modules: [],
    });
    expect(r.success).toBe(false);
  });

  it("rejects malformed composite course IDs", () => {
    const r = coursesStepSchema.safeParse({
      target_universities: ["imperial"],
      target_course_ids: ["not-a-course-id"],
      selected_choice_modules: [],
    });
    expect(r.success).toBe(false);
  });
});

describe("contextStepSchema — JEE consistency", () => {
  const base = {
    target_sitting: "oct_2026" as const,
    current_year: "year_12" as const,
    weekly_hours_available: 10,
    geography: "india" as const,
    school_id: null,
  };

  it("rejects 'na' jee_priority when JEE is in parallel curricula", () => {
    const r = contextStepSchema.safeParse({
      ...base,
      parallel_curricula: ["jee_main"],
      jee_priority: "na",
    });
    expect(r.success).toBe(false);
  });

  it("rejects non-'na' jee_priority when JEE is NOT in parallel curricula", () => {
    const r = contextStepSchema.safeParse({
      ...base,
      parallel_curricula: ["a_level"],
      jee_priority: "balanced",
    });
    expect(r.success).toBe(false);
  });

  it("accepts the consistent JEE+priority case", () => {
    const r = contextStepSchema.safeParse({
      ...base,
      parallel_curricula: ["jee_main"],
      jee_priority: "balanced",
    });
    expect(r.success).toBe(true);
  });

  it("rejects weekly_hours out of range", () => {
    expect(
      contextStepSchema.safeParse({
        ...base,
        parallel_curricula: [],
        jee_priority: "na",
        weekly_hours_available: 0,
      }).success,
    ).toBe(false);
    expect(
      contextStepSchema.safeParse({
        ...base,
        parallel_curricula: [],
        jee_priority: "na",
        weekly_hours_available: 41,
      }).success,
    ).toBe(false);
  });
});

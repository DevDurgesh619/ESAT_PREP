// Zod schemas for each onboarding step. Server actions parse raw FormData
// against these before touching the DB.
import { z } from "zod";
import {
  CURRENT_YEARS,
  GEOGRAPHIES,
  JEE_PRIORITIES,
  MODULES,
  PARALLEL_CURRICULA,
  SITTINGS,
  UNIVERSITIES,
} from "@/db/enums";
import { isCourseId } from "@/lib/ids";

const moduleSchema = z.enum(MODULES);

export const courseIdSchema = z
  .string()
  .refine(isCourseId, { message: "Malformed composite course ID" });

export const selectedChoiceModuleSchema = z.object({
  course_id: courseIdSchema,
  chosen_modules: z.array(moduleSchema).min(1).max(4),
});

// Step 1 — courses
export const coursesStepSchema = z.object({
  target_universities: z
    .array(z.enum(UNIVERSITIES))
    .min(1, "Select at least one university"),
  target_course_ids: z
    .array(courseIdSchema)
    .min(1, "Select at least one course"),
  selected_choice_modules: z.array(selectedChoiceModuleSchema),
});
export type CoursesStepInput = z.infer<typeof coursesStepSchema>;

// Step 2 — context
export const contextStepSchema = z
  .object({
    target_sitting: z.enum(SITTINGS),
    current_year: z.enum(CURRENT_YEARS),
    parallel_curricula: z.array(z.enum(PARALLEL_CURRICULA)),
    jee_priority: z.enum(JEE_PRIORITIES),
    weekly_hours_available: z
      .number({ coerce: true })
      .int()
      .min(1, "At least 1 hour per week")
      .max(40, "At most 40 hours per week"),
    geography: z.enum(GEOGRAPHIES),
    school_id: z.string().uuid().nullable(),
  })
  .superRefine((data, ctx) => {
    const hasJee =
      data.parallel_curricula.includes("jee_main") ||
      data.parallel_curricula.includes("jee_advanced");
    if (hasJee && data.jee_priority === "na") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["jee_priority"],
        message: "Pick a JEE priority when a JEE curriculum is selected",
      });
    }
    if (!hasJee && data.jee_priority !== "na") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["jee_priority"],
        message: "JEE priority should be 'na' when no JEE curriculum is selected",
      });
    }
  });
export type ContextStepInput = z.infer<typeof contextStepSchema>;

// Combined draft shape — what's stored in onboarding_draft.draft jsonb.
export const onboardingDraftShape = z.object({
  courses: coursesStepSchema.optional(),
  context: contextStepSchema.optional(),
});
export type OnboardingDraftShape = z.infer<typeof onboardingDraftShape>;

// Final review — both steps must be present and complete.
export const reviewSchema = z.object({
  courses: coursesStepSchema,
  context: contextStepSchema,
});
export type ReviewInput = z.infer<typeof reviewSchema>;

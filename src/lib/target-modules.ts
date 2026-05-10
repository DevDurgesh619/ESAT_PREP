// Spec §4.3 — compute target_modules from target_course_ids + selected_choice_modules.
// Pure function. No DB calls. Caller fetches CourseRequirement rows and passes them in.
import type { Module, MODULES } from "@/db/enums";
import type { CourseRequirement } from "@/db/schema/courses";
import type { SelectedChoiceModule } from "@/db/schema/users";

export class TargetModulesValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TargetModulesValidationError";
  }
}

export type CourseRequirementsById = Record<string, CourseRequirement>;

/**
 * Compute the target modules a student must prepare for, given their selected
 * courses and choice-module picks.
 *
 * Rules from spec §4.3:
 *   1. Look up each course in CourseRequirement.
 *   2. Union all required_modules across courses.
 *   3. For courses with choice_module_sets, add the chosen modules per the
 *      matching SelectedChoiceModule entry. Each picks[i] must come from
 *      choice_module_sets[i].
 *   4. m1 included by default.
 *
 * Edge case (pinned by Stage B plan §5): empty targetCourseIds returns ['m1'].
 * The pure function is permissive; the upstream Zod schema rejects empty
 * target_course_ids at the courses-step boundary, so users never reach this branch.
 */
export function computeTargetModules(
  targetCourseIds: readonly string[],
  selectedChoiceModules: readonly SelectedChoiceModule[],
  requirements: CourseRequirementsById,
): Module[] {
  const set = new Set<Module>(["m1"]); // step 4: m1 included by default

  for (const id of targetCourseIds) {
    const req = requirements[id];
    if (!req) {
      throw new TargetModulesValidationError(`Unknown course: ${id}`);
    }

    // step 2: union required_modules
    for (const m of req.requiredModules) set.add(m);

    // step 3: handle choice sets
    if (req.choiceModuleSets.length > 0) {
      const entry = selectedChoiceModules.find((s) => s.course_id === id);
      const picks = entry?.chosen_modules ?? [];

      if (picks.length !== req.choiceModuleSets.length) {
        throw new TargetModulesValidationError(
          `${id} requires ${req.choiceModuleSets.length} module choice(s); got ${picks.length}`,
        );
      }

      req.choiceModuleSets.forEach((allowed, i) => {
        const pick = picks[i]!;
        if (!allowed.includes(pick)) {
          throw new TargetModulesValidationError(
            `${id} choice ${i + 1} must be one of ${allowed.join(", ")}; got ${pick}`,
          );
        }
        set.add(pick);
      });
    }
  }

  // Stable, canonical ordering.
  const ORDER: Module[] = ["m1", "m2", "bio", "chem", "phys"];
  return ORDER.filter((m) => set.has(m));
}

// Type re-export for tests that don't want to depend on db/enums directly.
export type { Module, MODULES };

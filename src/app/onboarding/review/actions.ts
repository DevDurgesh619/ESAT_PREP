"use server";
import { redirect } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { courseRequirements } from "@/db/schema/courses";
import { studentProfiles } from "@/db/schema/users";
import { onboardingDrafts } from "@/db/schema/onboarding";
import { reviewSchema } from "@/lib/onboarding/schemas";
import { readDraft } from "@/lib/onboarding/draft";
import {
  computeTargetModules,
  TargetModulesValidationError,
} from "@/lib/target-modules";
import type { CourseRequirementsById } from "@/lib/target-modules";
import { requireUser } from "@/lib/session";
import { eq } from "drizzle-orm";

export type ReviewActionState = { error: string | null };

export async function commitReview(
  _prev: ReviewActionState,
  _form: FormData,
): Promise<ReviewActionState> {
  const cu = await requireUser();
  const draft = await readDraft(cu.user.id);

  const parsed = reviewSchema.safeParse(draft);
  if (!parsed.success) {
    return { error: "Onboarding is incomplete. Go back and fill out every step." };
  }
  const { courses, context } = parsed.data;

  // Load relevant CourseRequirement rows.
  const reqRows = await db.select().from(courseRequirements);
  const requirementsById: CourseRequirementsById = {};
  for (const r of reqRows) requirementsById[r.id] = r;

  let targetModules;
  try {
    targetModules = computeTargetModules(
      courses.target_course_ids,
      courses.selected_choice_modules,
      requirementsById,
    );
  } catch (e) {
    if (e instanceof TargetModulesValidationError) return { error: e.message };
    throw e;
  }

  await db.transaction(async (tx) => {
    await tx.insert(studentProfiles).values({
      userId: cu.user.id,
      targetUniversities: courses.target_universities,
      targetCourseIds: courses.target_course_ids,
      selectedChoiceModules: courses.selected_choice_modules,
      targetSitting: context.target_sitting,
      targetModules,
      parallelCurricula: context.parallel_curricula,
      jeePriority: context.jee_priority,
      weeklyHoursAvailable: context.weekly_hours_available,
      geography: context.geography,
      schoolId: context.school_id,
      currentYear: context.current_year,
      onboardingCompletedAt: sql`now()`,
    });

    await tx.delete(onboardingDrafts).where(eq(onboardingDrafts.userId, cu.user.id));
  });

  redirect("/dashboard");
}

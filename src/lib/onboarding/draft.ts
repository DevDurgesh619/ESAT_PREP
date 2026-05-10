// Read/merge/clear helpers for onboarding_draft rows.
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { onboardingDrafts } from "@/db/schema/onboarding";
import {
  onboardingDraftShape,
  type CoursesStepInput,
  type ContextStepInput,
  type OnboardingDraftShape,
} from "./schemas";

export async function readDraft(userId: string): Promise<OnboardingDraftShape> {
  const rows = await db
    .select()
    .from(onboardingDrafts)
    .where(eq(onboardingDrafts.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) return {};
  // Soft parse — if the stored shape drifts from the schema, treat as empty
  // and let the user re-do the steps. Better than crashing on stale data.
  const parsed = onboardingDraftShape.safeParse(row.draft);
  return parsed.success ? parsed.data : {};
}

async function upsert(
  userId: string,
  next: OnboardingDraftShape,
  stepCompleted: string,
): Promise<void> {
  await db
    .insert(onboardingDrafts)
    .values({ userId, draft: next, stepCompleted })
    .onConflictDoUpdate({
      target: onboardingDrafts.userId,
      set: { draft: next, stepCompleted, updatedAt: new Date() },
    });
}

export async function saveCoursesStep(
  userId: string,
  data: CoursesStepInput,
): Promise<void> {
  const current = await readDraft(userId);
  await upsert(userId, { ...current, courses: data }, "courses");
}

export async function saveContextStep(
  userId: string,
  data: ContextStepInput,
): Promise<void> {
  const current = await readDraft(userId);
  await upsert(userId, { ...current, context: data }, "context");
}

export async function deleteDraft(userId: string): Promise<void> {
  await db.delete(onboardingDrafts).where(eq(onboardingDrafts.userId, userId));
}

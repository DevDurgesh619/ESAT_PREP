"use server";
import { redirect } from "next/navigation";
import { contextStepSchema } from "@/lib/onboarding/schemas";
import { saveContextStep } from "@/lib/onboarding/draft";
import { requireUser } from "@/lib/session";

export type ContextActionState = { error: string | null };

export async function submitContextStep(
  _prev: ContextActionState,
  form: FormData,
): Promise<ContextActionState> {
  const cu = await requireUser();

  const parallel = form.getAll("parallel_curricula").map(String);

  const parsed = contextStepSchema.safeParse({
    target_sitting: form.get("target_sitting"),
    current_year: form.get("current_year"),
    parallel_curricula: parallel,
    jee_priority: form.get("jee_priority") || "na",
    weekly_hours_available: form.get("weekly_hours_available"),
    geography: form.get("geography"),
    school_id: (form.get("school_id") as string) || null,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  await saveContextStep(cu.user.id, parsed.data);
  redirect("/onboarding/review");
}

export async function getSchools(): Promise<{ id: string; name: string; city: string; country: string }[]> {
  const { db } = await import("@/db");
  const { schools } = await import("@/db/schema/schools");
  const rows = await db.select().from(schools).orderBy(schools.name);
  return rows.map((s) => ({ id: s.id, name: s.name, city: s.city, country: s.country }));
}

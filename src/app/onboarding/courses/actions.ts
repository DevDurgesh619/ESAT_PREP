"use server";
import { redirect } from "next/navigation";
import { coursesStepSchema } from "@/lib/onboarding/schemas";
import { saveCoursesStep } from "@/lib/onboarding/draft";
import { requireUser } from "@/lib/session";

export type CoursesActionState = { error: string | null };

export async function submitCoursesStep(
  _prev: CoursesActionState,
  form: FormData,
): Promise<CoursesActionState> {
  const cu = await requireUser();

  const payloadJson = form.get("payload");
  if (typeof payloadJson !== "string") {
    return { error: "Missing form payload" };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(payloadJson);
  } catch {
    return { error: "Malformed form payload" };
  }

  const parsed = coursesStepSchema.safeParse(raw);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  await saveCoursesStep(cu.user.id, parsed.data);
  redirect("/onboarding/context");
}

"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MODULES } from "@/db/enums";
import { requireUser } from "@/lib/session";
import { createTrainerSession, TrainerError } from "@/lib/practice/trainer";

export type StartActionState = { error: string | null };

const startInputSchema = z.object({
  module: z.enum(MODULES),
  count: z.coerce.number().int().min(1).max(25),
});

export async function startPacingSession(
  _prev: StartActionState,
  form: FormData,
): Promise<StartActionState> {
  const cu = await requireUser();
  const parsed = startInputSchema.safeParse({
    module: form.get("module"),
    count: form.get("count"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }

  try {
    const result = await createTrainerSession(cu.user.id, parsed.data.module, parsed.data.count);
    redirect(`/practice/pacing/${result.sessionId}`);
  } catch (e) {
    if (e instanceof TrainerError) return { error: e.message };
    throw e;
  }
}

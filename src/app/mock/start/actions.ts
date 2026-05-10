"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { MODULES, type Module } from "@/db/enums";
import { createMockSession, MockError } from "@/lib/mock/mock-session";

export type StartMockState = { error: string | null };

const StartSchema = z.object({
  module: z.enum(MODULES),
});

export async function startMockSession(
  _prev: StartMockState,
  formData: FormData,
): Promise<StartMockState> {
  const cu = await requireUser();
  const parsed = StartSchema.safeParse({ module: formData.get("module") });
  if (!parsed.success) return { error: "Pick a module." };
  try {
    const r = await createMockSession(cu.user.id, parsed.data.module as Module);
    redirect(`/mock/${r.sessionId}`);
  } catch (e) {
    if (e instanceof MockError) return { error: e.message };
    // Re-throw redirect (Next.js uses thrown redirects).
    throw e;
  }
}

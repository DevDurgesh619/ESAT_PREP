"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  recordDiagnosticAttempt,
  type RecordDiagnosticAttemptInput,
} from "@/lib/diagnostic/diagnostic-session";

async function assertSessionCookie(sessionId: string): Promise<void> {
  const c = await cookies();
  const cookieSession = c.get("dx_session")?.value;
  if (cookieSession !== sessionId) {
    throw new Error("session cookie mismatch");
  }
}

export async function submitDiagnosticAttempt(
  input: RecordDiagnosticAttemptInput,
): Promise<{ done: boolean; nextIndex: number | null }> {
  await assertSessionCookie(input.sessionId);
  const r = await recordDiagnosticAttempt(input);
  if (r.done) {
    redirect(`/diagnostic/results/${input.sessionId}`);
  }
  return r;
}

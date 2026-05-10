"use server";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  submitDiagnostic,
} from "@/lib/diagnostic/diagnostic-session";

export type SubmitDiagState = { error: string | null; ok: boolean };

const SubmitSchema = z.object({
  email: z.string().email().max(255),
  display_name: z.string().max(120).optional(),
  marketing_consent: z.union([z.literal("on"), z.literal(""), z.undefined()]).optional(),
  privacy_policy_accepted: z.literal("on"),
});

export async function captureEmail(
  _prev: SubmitDiagState,
  formData: FormData,
): Promise<SubmitDiagState> {
  const c = await cookies();
  const sessionId = c.get("dx_session")?.value;
  if (!sessionId) return { error: "Diagnostic session expired. Please start again.", ok: false };

  const parsed = SubmitSchema.safeParse({
    email: formData.get("email"),
    display_name: formData.get("display_name") ?? undefined,
    marketing_consent: formData.get("marketing_consent") ?? undefined,
    privacy_policy_accepted: formData.get("privacy_policy_accepted"),
  });
  if (!parsed.success) {
    return { error: "Please enter a valid email and accept the privacy policy.", ok: false };
  }

  try {
    await submitDiagnostic({
      sessionId,
      email: parsed.data.email,
      displayName: parsed.data.display_name?.trim() || null,
      targetUniversities: null,
      marketingConsent: parsed.data.marketing_consent === "on",
      privacyPolicyAcceptedAt: new Date(),
    });
  } catch (e) {
    if (e instanceof Error && /already submitted|complete/i.test(e.message)) {
      // Idempotent: just redirect.
    } else {
      throw e;
    }
  }

  // Clear cookie so the public page reads "you took this on YYYY-MM-DD" via
  // the email_hash if they revisit.
  c.delete("dx_session");

  // Redirect to signup with diagnostic context preserved in query string.
  redirect(
    `/signup?diagnostic_email=${encodeURIComponent(parsed.data.email)}`,
  );
}

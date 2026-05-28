// Signup domain logic. Pure-ish function — does DB writes but no HTTP/redirect
// concerns. The route's actions.ts is the thin wrapper that parses FormData
// and turns the result into a redirect or error.
//
// Stage UI.3 — email verification removed for the prototype. New accounts
// activate immediately on creation. Privacy-policy acceptance is implicit
// (recorded server-side with `now()`); restore the explicit checkbox before
// any real-user launch.
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { hashEmail, normalizeEmail } from "@/lib/email-hash";
import { encryptEmail } from "@/lib/crypto";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/password";

export const RETENTION_MONTHS = 24;

export const signupInputSchema = z.object({
  email: z.string().email().transform(normalizeEmail),
  password: z.string().min(MIN_PASSWORD_LENGTH),
  display_name: z.string().min(1).max(120),
});
export type SignupInput = z.infer<typeof signupInputSchema>;

export type SignupResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "email_taken" };

/**
 * Create a User row in `active` status. Returns userId on success,
 * `email_taken` if the email_hash already exists.
 */
export async function createAccount(input: SignupInput): Promise<SignupResult> {
  const emailHash = hashEmail(input.email);

  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.emailHash, emailHash))
    .limit(1);
  if (existing.length > 0) {
    return { ok: false, reason: "email_taken" };
  }

  const passwordHash = await hashPassword(input.password);
  const emailEncrypted = encryptEmail(input.email);

  const retentionAt = new Date();
  retentionAt.setMonth(retentionAt.getMonth() + RETENTION_MONTHS);

  const [row] = await db
    .insert(users)
    .values({
      emailHash,
      emailEncrypted,
      passwordHash,
      displayName: input.display_name,
      role: "student",
      status: "active",
      marketingConsent: false,
      // Implicit acceptance for the prototype — restore the explicit checkbox
      // before launch (see decisions log Stage UI.3).
      privacyPolicyAcceptedAt: new Date(),
      dataRetentionDeleteAfter: retentionAt,
    })
    .returning({ id: users.id });

  const userId = row!.id;

  // Stage E §4.8 — link any prior anonymous diagnostic submission for this
  // email_hash. Best-effort: a failure here must not block account creation.
  try {
    const { linkDiagnosticToUser } = await import(
      "@/lib/diagnostic/diagnostic-session"
    );
    await linkDiagnosticToUser(emailHash, userId);
  } catch (e) {
    console.error("[signup] linkDiagnosticToUser failed", e);
  }

  return { ok: true, userId };
}

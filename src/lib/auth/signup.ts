// Signup domain logic. Pure-ish function — does DB writes but no HTTP/redirect
// concerns. The route's actions.ts is the thin wrapper that parses FormData
// and turns the result into a redirect or error.
//
// Rate-limit seam: a future middleware can wrap this function call without
// rewriting any of the routing or page code.
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { hashEmail, normalizeEmail } from "@/lib/email-hash";
import { encryptEmail } from "@/lib/crypto";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/password";
import { issueToken } from "@/lib/auth-tokens";
import { sendEmail, buildVerificationEmail } from "@/lib/email";

export const RETENTION_MONTHS = 24;

export const signupInputSchema = z.object({
  email: z.string().email().transform(normalizeEmail),
  password: z.string().min(MIN_PASSWORD_LENGTH),
  display_name: z.string().min(1).max(120),
  marketing_consent: z.boolean().default(false),
  privacy_policy_accepted: z
    .boolean()
    .refine((v) => v === true, { message: "You must accept the privacy policy" }),
});
export type SignupInput = z.infer<typeof signupInputSchema>;

export type SignupResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "email_taken" };

/**
 * Create a User row, issue an email-verification token, send the verification
 * email. Returns userId on success, "email_taken" if the email_hash already
 * exists in the user table.
 */
export async function createAccount(
  input: SignupInput,
  baseUrl: string,
): Promise<SignupResult> {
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
      status: "pending_verification",
      marketingConsent: input.marketing_consent,
      privacyPolicyAcceptedAt: new Date(),
      dataRetentionDeleteAfter: retentionAt,
    })
    .returning({ id: users.id });

  const userId = row!.id;

  // Stage E §4.8 — link any prior anonymous diagnostic submission for this
  // email_hash. Updates DiagnosticSubmission.user_id and re-points the
  // associated content_session.user_id off the sentinel onto the real user.
  // Best-effort: a failure here must not block account creation.
  try {
    const { linkDiagnosticToUser } = await import(
      "@/lib/diagnostic/diagnostic-session"
    );
    await linkDiagnosticToUser(emailHash, userId);
  } catch (e) {
    console.error("[signup] linkDiagnosticToUser failed", e);
  }

  const { rawToken } = await issueToken(userId, "email_verification");
  const url = `${baseUrl}/verify/${rawToken}`;
  await sendEmail(buildVerificationEmail(input.email, url));

  return { ok: true, userId };
}

/**
 * Resend the verification email by issuing a new token (which invalidates
 * any prior unconsumed one). No-op if the user is already active.
 */
export async function resendVerification(
  userId: string,
  toEmail: string,
  baseUrl: string,
): Promise<void> {
  const { rawToken } = await issueToken(userId, "email_verification");
  const url = `${baseUrl}/verify/${rawToken}`;
  await sendEmail(buildVerificationEmail(toEmail, url));
}

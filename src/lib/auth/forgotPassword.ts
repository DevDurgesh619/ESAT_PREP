// Password reset — request side. Always returns ok to prevent email enumeration.
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { hashEmail, normalizeEmail } from "@/lib/email-hash";
import { decryptEmail } from "@/lib/crypto";
import { issueToken } from "@/lib/auth-tokens";
import { sendEmail, buildPasswordResetEmail } from "@/lib/email";

export const forgotPasswordInputSchema = z.object({
  email: z.string().email().transform(normalizeEmail),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordInputSchema>;

/**
 * Always returns ok. If the email matches a user, issue a reset token and
 * send the email. If it doesn't, do nothing — but timing should not leak
 * existence (negligible at scale; rate-limit middleware in front blunts probes).
 */
export async function requestPasswordReset(
  input: ForgotPasswordInput,
  baseUrl: string,
): Promise<{ ok: true }> {
  const emailHash = hashEmail(input.email);

  const rows = await db
    .select({ id: users.id, emailEncrypted: users.emailEncrypted })
    .from(users)
    .where(eq(users.emailHash, emailHash))
    .limit(1);

  const row = rows[0];
  if (row) {
    const { rawToken } = await issueToken(row.id, "password_reset");
    const url = `${baseUrl}/reset/${rawToken}`;
    const plainEmail = decryptEmail(row.emailEncrypted);
    await sendEmail(buildPasswordResetEmail(plainEmail, url));
  }

  return { ok: true };
}

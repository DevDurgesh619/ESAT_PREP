// Password reset — request side. Always returns ok to prevent email
// enumeration. Two hardening passes on top of the always-ok response:
//
//   1. Constant-time floor: every call sleeps to a uniform deadline, so an
//      attacker can't distinguish "found user + did work" from "no match"
//      by measuring response time.
//   2. Per-email-hash throttle: the same hash can request a reset at most
//      N times per hour. Excess requests are silently no-ops (still ok).
//      In-memory store — fine for the single-instance cohort phase;
//      pre-public-launch swap for a Redis-backed limiter.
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

// Uniform response time. ~500ms is below human-perceptible UI lag yet long
// enough to absorb the variance between the two code paths (DB lookup +
// optional token-issue + optional email-row insert).
const RESPONSE_FLOOR_MS = 500;

// Per-email throttle window. Keep in-memory; cleared if the server restarts,
// which is fine — we only need to defeat brute probes within a session.
const THROTTLE_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const THROTTLE_MAX_PER_WINDOW = 5;
const throttleStore: Map<string, number[]> = new Map();

function recordAttempt(emailHash: string, now: number): boolean {
  const recent = (throttleStore.get(emailHash) ?? []).filter(
    (t) => now - t < THROTTLE_WINDOW_MS,
  );
  recent.push(now);
  throttleStore.set(emailHash, recent);
  // Opportunistic GC: cap the map if it grows large.
  if (throttleStore.size > 5000) {
    for (const [k, ts] of throttleStore.entries()) {
      const live = ts.filter((t) => now - t < THROTTLE_WINDOW_MS);
      if (live.length === 0) throttleStore.delete(k);
      else throttleStore.set(k, live);
    }
  }
  return recent.length <= THROTTLE_MAX_PER_WINDOW;
}

/**
 * Always returns ok. Constant-time floor; per-email throttle. If the email
 * matches a user and the throttle hasn't tripped, issue a reset token and
 * write the email to the outbox.
 */
export async function requestPasswordReset(
  input: ForgotPasswordInput,
  baseUrl: string,
): Promise<{ ok: true }> {
  const startedAt = Date.now();
  const emailHash = hashEmail(input.email);
  const allowed = recordAttempt(emailHash, startedAt);

  if (allowed) {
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
  }

  // Pad to the uniform floor before returning.
  const elapsed = Date.now() - startedAt;
  if (elapsed < RESPONSE_FLOOR_MS) {
    await new Promise((r) => setTimeout(r, RESPONSE_FLOOR_MS - elapsed));
  }

  return { ok: true };
}

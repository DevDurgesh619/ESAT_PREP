// Signin domain logic. Returns a result enum; the route wrapper turns it into
// a redirect (with Auth.js signIn for the session cookie) or a form error.
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { hashEmail, normalizeEmail } from "@/lib/email-hash";
import { verifyPassword } from "@/lib/password";

export const signinInputSchema = z.object({
  email: z.string().email().transform(normalizeEmail),
  password: z.string().min(1),
});
export type SigninInput = z.infer<typeof signinInputSchema>;

export type SigninResult =
  | { ok: true; userId: string; status: "active" | "pending_verification" | "suspended" }
  | { ok: false; reason: "invalid_credentials" };

/**
 * Verify credentials. On success, bumps last_active_at. Does NOT establish
 * a session — caller invokes Auth.js signIn() with the returned user info.
 */
export async function verifyCredentials(input: SigninInput): Promise<SigninResult> {
  const emailHash = hashEmail(input.email);

  const rows = await db
    .select({
      id: users.id,
      passwordHash: users.passwordHash,
      status: users.status,
    })
    .from(users)
    .where(eq(users.emailHash, emailHash))
    .limit(1);

  const row = rows[0];
  if (!row) return { ok: false, reason: "invalid_credentials" };

  const ok = await verifyPassword(input.password, row.passwordHash);
  if (!ok) return { ok: false, reason: "invalid_credentials" };

  // Bump last_active_at only on successful auth.
  await db
    .update(users)
    .set({ lastActiveAt: sql`now()` })
    .where(eq(users.id, row.id));

  return { ok: true, userId: row.id, status: row.status };
}

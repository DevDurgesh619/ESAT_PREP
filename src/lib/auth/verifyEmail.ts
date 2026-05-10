// Email-verification consumer. Token comes from the URL.
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { consumeToken } from "@/lib/auth-tokens";

export type VerifyEmailResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "not_found" | "expired" | "already_consumed" };

export async function verifyEmail(rawToken: string): Promise<VerifyEmailResult> {
  const result = await consumeToken(rawToken, "email_verification");
  if (!result.ok) return result;

  await db
    .update(users)
    .set({ status: "active", updatedAt: sql`now()` })
    .where(eq(users.id, result.userId));

  return { ok: true, userId: result.userId };
}

// Password reset — consume side. Token comes from the URL.
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { consumeToken } from "@/lib/auth-tokens";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/lib/password";

export const resetPasswordInputSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(MIN_PASSWORD_LENGTH),
});
export type ResetPasswordInput = z.infer<typeof resetPasswordInputSchema>;

export type ResetPasswordResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "not_found" | "expired" | "already_consumed" };

export async function resetPassword(
  input: ResetPasswordInput,
): Promise<ResetPasswordResult> {
  const tokenResult = await consumeToken(input.token, "password_reset");
  if (!tokenResult.ok) return tokenResult;

  const passwordHash = await hashPassword(input.password);
  await db
    .update(users)
    .set({ passwordHash, updatedAt: sql`now()` })
    .where(eq(users.id, tokenResult.userId));

  return { ok: true, userId: tokenResult.userId };
}

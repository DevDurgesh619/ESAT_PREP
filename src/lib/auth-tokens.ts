// Auth tokens for email verification and password reset.
// The raw token is delivered only via email; the DB stores a SHA-256 hash.
// Reissuing a token consumes any prior unconsumed token of the same purpose.
import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { authTokens } from "@/db/schema/auth-tokens";
import type { AuthToken } from "@/db/schema/auth-tokens";

export type AuthTokenPurpose = "email_verification" | "password_reset";

const TOKEN_BYTES = 32; // 256 bits, base64url ≈ 43 chars
const DEFAULT_TTL_MS = {
  email_verification: 24 * 60 * 60 * 1000, // 24h
  password_reset: 60 * 60 * 1000, // 1h
} satisfies Record<AuthTokenPurpose, number>;

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/**
 * Issue a fresh token for (userId, purpose). If an unconsumed token already
 * exists for this pair, mark it consumed in the same transaction so the
 * partial unique index stays satisfied and the prior token cannot be replayed.
 *
 * Returns the raw token (never persisted) — caller embeds it in the email URL.
 */
export async function issueToken(
  userId: string,
  purpose: AuthTokenPurpose,
  ttlMs: number = DEFAULT_TTL_MS[purpose],
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = randomBytes(TOKEN_BYTES).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMs);

  await db.transaction(async (tx) => {
    // Invalidate any unconsumed token of this purpose for this user.
    await tx
      .update(authTokens)
      .set({ consumedAt: sql`now()` })
      .where(
        and(
          eq(authTokens.userId, userId),
          eq(authTokens.purpose, purpose),
          isNull(authTokens.consumedAt),
        ),
      );

    await tx.insert(authTokens).values({
      userId,
      purpose,
      tokenHash,
      expiresAt,
    });
  });

  return { rawToken, expiresAt };
}

export type ConsumeResult =
  | { ok: true; userId: string }
  | { ok: false; reason: "not_found" | "expired" | "already_consumed" };

/**
 * Consume a token: verify hash matches, purpose matches, not expired, not
 * already consumed; mark consumed atomically. Returns the userId on success.
 */
export async function consumeToken(
  rawToken: string,
  purpose: AuthTokenPurpose,
): Promise<ConsumeResult> {
  const tokenHash = hashToken(rawToken);

  return await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(authTokens)
      .where(and(eq(authTokens.tokenHash, tokenHash), eq(authTokens.purpose, purpose)))
      .limit(1);

    const row = rows[0];
    if (!row) return { ok: false, reason: "not_found" } as const;
    if (row.consumedAt) return { ok: false, reason: "already_consumed" } as const;
    if (row.expiresAt.getTime() < Date.now())
      return { ok: false, reason: "expired" } as const;

    await tx
      .update(authTokens)
      .set({ consumedAt: sql`now()` })
      .where(eq(authTokens.id, row.id));

    return { ok: true, userId: row.userId } as const;
  });
}

export type { AuthToken };

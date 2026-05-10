// Stage B: email verification and password reset tokens.
// Token plaintext is delivered only via email; the DB stores SHA-256 hashes
// so a leaked DB cannot replay tokens.
import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";
import { authTokenPurposeEnum } from "../enums";
import { users } from "./users";

export const authTokens = pgTable(
  "auth_token",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: authTokenPurposeEnum("purpose").notNull(),
    // sha256(rawToken) — never store the raw token.
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userPurposeIdx: index("auth_token_user_purpose_idx").on(t.userId, t.purpose),
    tokenHashIdx: index("auth_token_hash_idx").on(t.tokenHash),
    // Partial unique index "(user_id, purpose) WHERE consumed_at IS NULL"
    // is created in drizzle/manual/0002_auth_token_partial_uq.sql.
  }),
);

export type AuthToken = typeof authTokens.$inferSelect;
export type NewAuthToken = typeof authTokens.$inferInsert;

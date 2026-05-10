// Stage B: onboarding draft + dev email outbox.
import { pgTable, uuid, text, timestamp, jsonb } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./users";

// Holds partial StudentProfile data across the multi-step wizard. Deleted
// transactionally when the final review step inserts a complete student_profile.
// Pre-launch task: schedule a cleanup job for rows older than 30 days.
export const onboardingDrafts = pgTable("onboarding_draft", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  stepCompleted: text("step_completed"),
  draft: jsonb("draft").notNull().default(sql`'{}'::jsonb`),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type OnboardingDraft = typeof onboardingDrafts.$inferSelect;

// DEV ONLY — populated by lib/email.ts when NODE_ENV !== 'production'.
// Pre-launch task: when real SMTP/transactional email is wired, drop this
// table AND remove the dev-sender code path entirely (don't just gate it).
export const devEmailOutbox = pgTable("dev_email_outbox", {
  id: uuid("id").primaryKey().defaultRandom(),
  toEmail: text("to_email").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  metadata: jsonb("metadata").notNull().default(sql`'{}'::jsonb`),
  sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
});

export type DevEmailOutbox = typeof devEmailOutbox.$inferSelect;

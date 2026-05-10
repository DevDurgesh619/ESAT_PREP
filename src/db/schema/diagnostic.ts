// Spec §2.17
import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { users } from "./users";
import { contentSessions } from "./sessions";
import type { PACING_SUMMARY } from "../enums";

// DiagnosticResult shape per spec §2.17
export type DiagnosticResult = {
  modules_assessed: string[];
  per_module_estimated_range: Record<string, { low: number; high: number }>;
  per_module_confidence: Record<string, "low" | "medium" | "high">;
  weakest_module: string;
  strongest_module: string;
  recommended_focus_topics: string[];
  pacing_summary: (typeof PACING_SUMMARY)[number];
};

export const diagnosticSubmissions = pgTable(
  "diagnostic_submission",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    emailHash: text("email_hash").notNull(),
    emailEncrypted: text("email_encrypted").notNull(),
    displayName: text("display_name"),
    targetUniversities: text("target_universities").array(),
    diagnosticSessionId: uuid("diagnostic_session_id")
      .notNull()
      .references(() => contentSessions.id, { onDelete: "restrict" }),
    resultSummary: jsonb("result_summary").notNull().$type<DiagnosticResult>(),
    marketingConsent: boolean("marketing_consent").notNull().default(false),
    privacyPolicyAcceptedAt: timestamp("privacy_policy_accepted_at", {
      withTimezone: true,
    }).notNull(),
    dataRetentionDeleteAfter: timestamp("data_retention_delete_after", {
      withTimezone: true,
    }).notNull(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  },
  (t) => ({
    emailHashIdx: index("diag_email_hash_idx").on(t.emailHash),
    userIdx: index("diag_user_idx").on(t.userId),
  }),
);

export type DiagnosticSubmission = typeof diagnosticSubmissions.$inferSelect;

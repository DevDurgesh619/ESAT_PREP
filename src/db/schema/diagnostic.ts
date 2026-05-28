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

// Per-topic breakdown row used to surface granular "focus topics" beyond
// the broad weakest_module / level-1 names. Each row is one primary-topic
// leaf across the diagnostic's actions.
export type DiagnosticTopicBreakdown = {
  topicId: string;
  slug: string; // e.g. "phys.mechanics.kinematics"
  name: string;
  module: string;
  attempted: number; // total actions on this topic
  correct: number; // correct_fast + correct_slow
  wrong: number; // wrong_fast + wrong_slow
  abandoned: number; // unanswered / strategic_abandon
  accuracy: number; // correct / attempted (0..1)
};

// DiagnosticResult shape per spec §2.17 (+ topic_breakdown extension)
export type DiagnosticResult = {
  modules_assessed: string[];
  per_module_estimated_range: Record<string, { low: number; high: number }>;
  per_module_confidence: Record<string, "low" | "medium" | "high">;
  weakest_module: string;
  strongest_module: string;
  recommended_focus_topics: string[];
  pacing_summary: (typeof PACING_SUMMARY)[number];
  // Stage F.5: present whenever strongest_module === weakest_module. Two
  // shapes: (a) only one module had data; (b) multiple modules with
  // identical mid-readiness. Renderers fall through to this string and
  // suppress the strongest/weakest/suggested-focus stanza.
  single_or_flat_comparison_copy?: string;
  // Topic-level granularity. Sorted by ascending accuracy (weakest first),
  // tiebroken by attempted desc. May be empty when the diagnostic has no
  // primary topic data (legacy submissions pre-extension).
  topic_breakdown?: DiagnosticTopicBreakdown[];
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

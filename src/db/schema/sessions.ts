// Spec §2.13, §2.14, §7
import {
  pgTable,
  uuid,
  integer,
  timestamp,
  jsonb,
  index,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  sessionContextEnum,
  sessionStatusEnum,
  sessionEventTypeEnum,
  moduleEnum,
  readinessConfidenceEnum,
} from "../enums";
import type { Module } from "../enums";
import { users } from "./users";
import { contentSets } from "./sets";
import { contentItems, contentItemVersions } from "./content";

// SessionState (spec §7.1) — serialized into the `state` jsonb column.
export type SessionQuestion = {
  content_item_id: string;
  content_item_version_id: string;
  selected_option_index: number | null;
  flagged: boolean;
  time_spent_seconds: number;
  visited_count: number;
  eliminated_option_indices: number[];
  answer_confidence: "sure" | "partial_elimination" | "guess" | null;
  was_marked_guess: boolean;
};

export type SessionStateDoc = {
  module: Module;
  content_set_id: string;
  total_questions: number;
  total_time_seconds: number;
  questions: SessionQuestion[];
  current_question_index: number;
  flagged_question_indices: number[];
  time_remaining_seconds: number;
  status: "in_progress" | "paused" | "submitted" | "expired" | "abandoned";
  started_at: string;
  last_activity_at: string;
  submitted_at: string | null;
  // Only set for diagnostic sessions: the modules the student picked
  // on /diagnostic/start. Used so the result page can label the
  // coverage of the diagnostic without re-reading every action.
  selected_modules?: Module[];
};

export const contentSessions = pgTable(
  "content_session",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    context: sessionContextEnum("context").notNull(),
    contentSetId: uuid("content_set_id").references(() => contentSets.id, {
      onDelete: "set null",
    }),
    module: moduleEnum("module"),
    state: jsonb("state").notNull().$type<SessionStateDoc>(),
    sessionStatus: sessionStatusEnum("session_status").notNull().default("in_progress"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    totalTimeSeconds: integer("total_time_seconds"),
    rawScore: integer("raw_score"),

    // §2.14 — range with explicit confidence framing; never a point estimate.
    readinessEstimateLow: doublePrecision("readiness_estimate_low"),
    readinessEstimateHigh: doublePrecision("readiness_estimate_high"),
    readinessConfidence: readinessConfidenceEnum("readiness_confidence"),
  },
  (t) => ({
    userIdx: index("session_user_idx").on(t.userId),
    contextIdx: index("session_context_idx").on(t.context),
    statusIdx: index("session_status_idx").on(t.sessionStatus),
  }),
);

export type ContentSession = typeof contentSessions.$inferSelect;

// ── Session events (§2.13) ─────────────────────────────────────────────────

export const sessionEvents = pgTable(
  "session_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => contentSessions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventType: sessionEventTypeEnum("event_type").notNull(),
    questionIndex: integer("question_index"),
    contentItemId: uuid("content_item_id").references(() => contentItems.id, {
      onDelete: "set null",
    }),
    contentItemVersionId: uuid("content_item_version_id").references(
      () => contentItemVersions.id,
      { onDelete: "set null" },
    ),
    payload: jsonb("payload").notNull().default(sql`'{}'::jsonb`),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    sessionIdx: index("session_event_session_idx").on(t.sessionId),
    userIdx: index("session_event_user_idx").on(t.userId),
    occurredIdx: index("session_event_occurred_idx").on(t.occurredAt),
  }),
);

export type SessionEvent = typeof sessionEvents.$inferSelect;

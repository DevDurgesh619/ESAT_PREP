// Spec §2.12 — append-only. Update/delete are revoked at the role level
// in drizzle/0001_constraints.sql.
import {
  pgTable,
  uuid,
  integer,
  boolean,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  actionContextEnum,
  outcomeEnum,
  outcomeClassificationEnum,
  answerConfidenceEnum,
} from "../enums";
import { users } from "./users";
import { contentItems, contentItemVersions } from "./content";

export const actions = pgTable(
  "action",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    contentItemId: uuid("content_item_id")
      .notNull()
      .references(() => contentItems.id, { onDelete: "restrict" }),
    // Critical: the version the student actually saw. Non-nullable.
    contentItemVersionId: uuid("content_item_version_id")
      .notNull()
      .references(() => contentItemVersions.id, { onDelete: "restrict" }),
    context: actionContextEnum("context").notNull(),
    contextSessionId: uuid("context_session_id"),

    outcome: outcomeEnum("outcome").notNull(),
    outcomeClassification: outcomeClassificationEnum("outcome_classification").notNull(),

    selectedOptionIndex: integer("selected_option_index"),
    timeSpentSeconds: integer("time_spent_seconds").notNull(),
    wasWithinTarget: boolean("was_within_target").notNull(),

    // Strategic-answering fields (§2.12, §6.5)
    answerConfidence: answerConfidenceEnum("answer_confidence"),
    wasMarkedGuess: boolean("was_marked_guess").notNull().default(false),
    eliminatedOptionIndices: integer("eliminated_option_indices")
      .array()
      .notNull()
      .default(sql`'{}'::int[]`),

    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("action_user_idx").on(t.userId),
    contentItemIdx: index("action_content_item_idx").on(t.contentItemId),
    versionIdx: index("action_version_idx").on(t.contentItemVersionId),
    sessionIdx: index("action_session_idx").on(t.contextSessionId),
    occurredIdx: index("action_occurred_idx").on(t.occurredAt),
  }),
);

export type Action = typeof actions.$inferSelect;
export type NewAction = typeof actions.$inferInsert;

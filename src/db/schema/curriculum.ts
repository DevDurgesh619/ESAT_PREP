// Spec §2.15
import {
  pgTable,
  uuid,
  integer,
  timestamp,
  jsonb,
  doublePrecision,
  index,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { taskTypeEnum, taskStatusEnum, taskGeneratorEnum } from "../enums";
import type { Module } from "../enums";
import { users } from "./users";
import { contentSets } from "./sets";
import { contentSessions } from "./sessions";

// §2.15 ContentFilter — a query spec embedded as jsonb on the task row.
export type ContentFilter = {
  modules?: Module[];
  topic_ids?: string[];
  difficulty_bands?: ("easy" | "medium" | "hard")[];
  count: number;
  exclude_seen_recently_days?: number;
};

export const curriculumTasks = pgTable(
  "curriculum_task",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskType: taskTypeEnum("task_type").notNull(),

    contentFilter: jsonb("content_filter").notNull().$type<ContentFilter>(),
    contentSetId: uuid("content_set_id").references(() => contentSets.id, {
      onDelete: "set null",
    }),

    // DAG structure — uuid[] of prerequisite task IDs (same user). Cycle prevention
    // is enforced at insert time in app code; Postgres can't do this declaratively.
    prerequisiteTaskIds: uuid("prerequisite_task_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),
    priorityWeight: doublePrecision("priority_weight").notNull().default(0.5),
    estimatedDurationMinutes: integer("estimated_duration_minutes").notNull(),

    scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
    hardDeadline: timestamp("hard_deadline", { withTimezone: true }),

    status: taskStatusEnum("status").notNull().default("pending"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    completedSessionId: uuid("completed_session_id").references(
      () => contentSessions.id,
      { onDelete: "set null" },
    ),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
    generatedBy: taskGeneratorEnum("generated_by").notNull(),
  },
  (t) => ({
    userIdx: index("curriculum_task_user_idx").on(t.userId),
    statusIdx: index("curriculum_task_status_idx").on(t.status),
    scheduledIdx: index("curriculum_task_scheduled_idx").on(t.scheduledFor),
    priorityCheck: check(
      "curriculum_task_priority_range",
      sql`${t.priorityWeight} >= 0.0 AND ${t.priorityWeight} <= 1.0`,
    ),
  }),
);

export type CurriculumTask = typeof curriculumTasks.$inferSelect;

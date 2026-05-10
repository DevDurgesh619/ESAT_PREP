// Spec §2.16 — DB-level NOT NULL on cohort_definition, sample_size, caveat_notes.
// "No row can be inserted without disclosure rigor."
import { pgTable, uuid, text, integer, timestamp, index } from "drizzle-orm/pg-core";
import { sittingEnum, outcomeVisibilityEnum } from "../enums";

export const cohortOutcomes = pgTable(
  "cohort_outcome",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cohortLabel: text("cohort_label").notNull(),
    cohortDefinition: text("cohort_definition").notNull(),
    sampleSize: integer("sample_size").notNull(),
    sitting: sittingEnum("sitting").notNull(),
    metricName: text("metric_name").notNull(),
    metricValue: text("metric_value").notNull(),
    caveatNotes: text("caveat_notes").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull().defaultNow(),
    visibility: outcomeVisibilityEnum("visibility").notNull().default("internal_only"),
  },
  (t) => ({
    sittingIdx: index("cohort_outcome_sitting_idx").on(t.sitting),
    visibilityIdx: index("cohort_outcome_visibility_idx").on(t.visibility),
  }),
);

export type CohortOutcome = typeof cohortOutcomes.$inferSelect;

// Spec §2.11, §4 — composite course IDs as PRIMARY KEY (text), e.g. "imperial:H600".
import {
  pgTable,
  text,
  integer,
  timestamp,
  jsonb,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { universityEnum, courseEffectiveYearEnum } from "../enums";
import type { Module } from "../enums";

export const courseRequirements = pgTable(
  "course_requirement",
  {
    // Composite ID, e.g. "imperial:H600". Primary key, all lowercase.
    id: text("id").primaryKey(),
    university: universityEnum("university").notNull(),
    ucasCourseCode: text("ucas_course_code").notNull(),
    courseName: text("course_name").notNull(),
    requiredModules: text("required_modules")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`)
      .$type<Module[]>(),
    // Each entry is a choice set: pick at least one module from each.
    choiceModuleSets: jsonb("choice_module_sets")
      .notNull()
      .default(sql`'[]'::jsonb`)
      .$type<Module[][]>(),
    totalModulesRequired: integer("total_modules_required").notNull(),
    effectiveFrom: courseEffectiveYearEnum("effective_from").notNull(),
    effectiveTo: courseEffectiveYearEnum("effective_to"),
    sourceUrl: text("source_url").notNull(),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }).notNull(),
    notes: text("notes"),
  },
  (t) => ({
    universityIdx: index("course_requirement_university_idx").on(t.university),
    ucasIdx: index("course_requirement_ucas_idx").on(t.ucasCourseCode),
  }),
);

export type CourseRequirement = typeof courseRequirements.$inferSelect;
export type NewCourseRequirement = typeof courseRequirements.$inferInsert;

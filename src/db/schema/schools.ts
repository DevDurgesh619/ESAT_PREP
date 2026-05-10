// Spec §2.4
import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";
import { schoolTierEnum, CURRICULUM_TYPES } from "../enums";
import { sql } from "drizzle-orm";

export const schools = pgTable(
  "school",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    country: text("country").notNull(),
    // Postgres text[] — values constrained to CURRICULUM_TYPES at app layer (Zod).
    // v2.1 spec correction: 'cbse_aissce' removed (redundant with 'cbse').
    curriculumTypes: text("curriculum_types").array().notNull().default(sql`'{}'::text[]`),
    tier: schoolTierEnum("tier").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    nameIdx: index("school_name_idx").on(t.name),
    countryIdx: index("school_country_idx").on(t.country),
  }),
);

export type School = typeof schools.$inferSelect;
export type NewSchool = typeof schools.$inferInsert;
export const VALID_SCHOOL_CURRICULUM_TYPES = CURRICULUM_TYPES;

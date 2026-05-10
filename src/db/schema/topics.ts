// Spec §2.8, §2.9, §3
import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  uniqueIndex,
  index,
  smallint,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { moduleEnum, externalCurriculumEnum, crossCoverageEnum } from "../enums";

export const topics = pgTable(
  "topic",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    parentId: uuid("parent_id").references((): AnyPgColumn => topics.id, {
      onDelete: "restrict",
    }),
    // 0 = module, 1 = topic group, 2 = specific topic
    level: smallint("level").notNull(),
    module: moduleEnum("module").notNull(),
    name: text("name").notNull(),
    // e.g. "m2.differentiation.stationary_points" — immutable once published
    slug: text("slug").notNull(),
    // section number from UAT-UK ESAT Content Specification (April 2025)
    specReference: text("spec_reference"),
    // examinable vs assumed prior knowledge
    isExaminable: boolean("is_examinable").notNull().default(true),
    displayOrder: integer("display_order").notNull().default(0),
  },
  (t) => ({
    slugUnique: uniqueIndex("topic_slug_uq").on(t.slug),
    parentIdx: index("topic_parent_idx").on(t.parentId),
    moduleIdx: index("topic_module_idx").on(t.module),
  }),
);

export type Topic = typeof topics.$inferSelect;
export type NewTopic = typeof topics.$inferInsert;

// ── Cross-curriculum mappings (§2.9; empty at MVP) ─────────────────────────

export const crossCurriculumMappings = pgTable(
  "cross_curriculum_mapping",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    esatTopicId: uuid("esat_topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    externalCurriculum: externalCurriculumEnum("external_curriculum").notNull(),
    externalTopicName: text("external_topic_name").notNull(),
    coverage: crossCoverageEnum("coverage").notNull(),
    notes: text("notes"),
  },
  (t) => ({
    esatTopicIdx: index("xc_mapping_topic_idx").on(t.esatTopicId),
    externalIdx: index("xc_mapping_external_idx").on(t.externalCurriculum),
  }),
);

export type CrossCurriculumMapping = typeof crossCurriculumMappings.$inferSelect;

// Spec §2.6, §2.7
import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  itemTypeEnum,
  moduleEnum,
  difficultyBandEnum,
  calculatorRiskEnum,
  guessEliminabilityEnum,
  overlapEnum,
  sourceEnum,
  licenseStatusEnum,
  rightsReviewStatusEnum,
  reusabilityRatingEnum,
  contentItemStatusEnum,
  TRAP_CLASSIFICATIONS,
} from "../enums";
import { topics } from "./topics";
import { users } from "./users";

// Per spec §2.7 — option body is markdown+LaTeX; trap_classification drives
// the explanation_traps content surface.
// `image_path` (Stage UI.2): optional diagram for the option, stored as a path
// relative to the gitignored content/questions/images/ directory and served
// via /api/content-image. Absent for text-only options (the common case).
export type ContentOption = {
  index: number;
  body: string;
  trap_classification: (typeof TRAP_CLASSIFICATIONS)[number];
  image_path?: string;
};

export const contentItems = pgTable(
  "content_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    itemType: itemTypeEnum("item_type").notNull(),

    module: moduleEnum("module").notNull(),
    primaryTopicId: uuid("primary_topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "restrict" }),
    secondaryTopicIds: uuid("secondary_topic_ids")
      .array()
      .notNull()
      .default(sql`'{}'::uuid[]`),

    difficultyBand: difficultyBandEnum("difficulty_band").notNull().default("unrated"),
    calculatorRisk: calculatorRiskEnum("calculator_risk").notNull(),
    guessEliminability: guessEliminabilityEnum("guess_eliminability").notNull(),

    jeeOverlap: overlapEnum("jee_overlap").notNull().default("na"),
    ibOverlap: overlapEnum("ib_overlap").notNull().default("na"),
    aLevelOverlap: overlapEnum("a_level_overlap").notNull().default("na"),

    // Composite course IDs — empty array means "all courses".
    courseRelevance: text("course_relevance")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),

    source: sourceEnum("source").notNull(),
    sourceYear: integer("source_year"),
    sourcePaperRef: text("source_paper_ref"),
    sourceUrl: text("source_url"),
    sourceLicenseStatus: licenseStatusEnum("source_license_status").notNull(),
    rightsReviewStatus: rightsReviewStatusEnum("rights_review_status")
      .notNull()
      .default("pending"),

    // Idempotency key for CSV bulk imports (Stage C). Nullable so Wallick-original
    // items written via an admin UI later don't need one. UNIQUE so re-imports
    // collapse to UPDATE-or-no-op rather than duplicate INSERTs.
    externalId: text("external_id"),

    reusabilityRating: reusabilityRatingEnum("reusability_rating"),

    // 89 default for ESAT exam_items; see spec §2.6.
    // Resolution rule (logged in 01_decisions_log.md): item-level value is the
    // default for new versions; the version's target_seconds is canonical at read time.
    defaultTargetSeconds: integer("default_target_seconds").notNull(),

    status: contentItemStatusEnum("status").notNull().default("draft"),
    // Diagnostic anchor: items with this flag set appear on every diagnostic
    // for cross-cohort comparability (spec §11). Manually flipped via
    // scripts/seed-diagnostic-anchors.ts; typically <20 rows total.
    diagnosticAnchor: boolean("diagnostic_anchor").notNull().default(false),
    currentVersionId: uuid("current_version_id").references(
      (): AnyPgColumn => contentItemVersions.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    retiredAt: timestamp("retired_at", { withTimezone: true }),
    retiredReason: text("retired_reason"),
  },
  (t) => ({
    moduleIdx: index("content_item_module_idx").on(t.module),
    primaryTopicIdx: index("content_item_primary_topic_idx").on(t.primaryTopicId),
    statusIdx: index("content_item_status_idx").on(t.status),
    rightsIdx: index("content_item_rights_idx").on(t.rightsReviewStatus),
    externalIdUnique: uniqueIndex("content_item_external_id_uq").on(t.externalId),
  }),
);

export type ContentItem = typeof contentItems.$inferSelect;
export type NewContentItem = typeof contentItems.$inferInsert;

// ── Content item versions ──────────────────────────────────────────────────

export const contentItemVersions = pgTable(
  "content_item_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contentItemId: uuid("content_item_id")
      .notNull()
      .references(() => contentItems.id, { onDelete: "cascade" }),
    versionNumber: integer("version_number").notNull(),

    questionBody: text("question_body").notNull(),
    // Stage UI.2: optional primary diagram for the question. Path relative to
    // content/questions/images/ (gitignored), served via /api/content-image.
    questionImagePath: text("question_image_path"),
    // Stage H: optional options-table diagram. When set, the renderer shows
    // this image immediately above the lettered option buttons. Used when the
    // CSV body carries an `[OPTIONS_TABLE: …]` marker — i.e. the answer
    // choices are presented as a single composite image rather than per-option
    // text. Holds the full /api/content-image/<slug>/<filename> URL.
    optionsTableImagePath: text("options_table_image_path"),
    options: jsonb("options").notNull().default(sql`'[]'::jsonb`).$type<ContentOption[]>(),
    correctOptionIndex: integer("correct_option_index"),
    explanationFast: text("explanation_fast"),
    explanationFull: text("explanation_full"),
    explanationTraps: text("explanation_traps"),
    targetSeconds: integer("target_seconds").notNull(),

    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    changeSummary: text("change_summary").notNull(),
    isCurrent: boolean("is_current").notNull().default(false),
  },
  (t) => ({
    contentItemIdx: index("civ_content_item_idx").on(t.contentItemId),
    versionUnique: uniqueIndex("civ_item_version_uq").on(t.contentItemId, t.versionNumber),
    // Partial unique index: at most one current version per content_item.
    // Created via raw SQL in a follow-up migration since drizzle-kit's partial-index
    // support varies by version. See drizzle/0001_constraints.sql.
  }),
);

export type ContentItemVersion = typeof contentItemVersions.$inferSelect;

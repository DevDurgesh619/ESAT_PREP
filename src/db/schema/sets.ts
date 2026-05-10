// Spec §2.10
import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { setTypeEnum, moduleEnum, contentSetStatusEnum } from "../enums";
import { contentItems } from "./content";

export const contentSets = pgTable(
  "content_set",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    setType: setTypeEnum("set_type").notNull(),
    module: moduleEnum("module"),
    title: text("title").notNull(),
    description: text("description"),
    totalTimeSeconds: integer("total_time_seconds"),
    totalQuestions: integer("total_questions").notNull(),
    status: contentSetStatusEnum("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    setTypeIdx: index("content_set_type_idx").on(t.setType),
    moduleIdx: index("content_set_module_idx").on(t.module),
  }),
);

export type ContentSet = typeof contentSets.$inferSelect;

export const contentSetItems = pgTable(
  "content_set_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contentSetId: uuid("content_set_id")
      .notNull()
      .references(() => contentSets.id, { onDelete: "cascade" }),
    contentItemId: uuid("content_item_id")
      .notNull()
      .references(() => contentItems.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
  },
  (t) => ({
    setIdx: index("csi_set_idx").on(t.contentSetId),
    setPositionUnique: uniqueIndex("csi_set_position_uq").on(t.contentSetId, t.position),
  }),
);

export type ContentSetItem = typeof contentSetItems.$inferSelect;

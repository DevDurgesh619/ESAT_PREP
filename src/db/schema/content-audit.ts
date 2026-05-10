// Stage C: append-only audit log for admin actions on ContentItem rows.
// Data-only at MVP — no admin UI surface yet. Cheap to add now, expensive to
// retrofit since historical decisions can't be reconstructed.
import { pgTable, uuid, text, timestamp, index } from "drizzle-orm/pg-core";
import { contentItemAuditActionEnum } from "../enums";
import { users } from "./users";
import { contentItems } from "./content";

export const contentItemAudit = pgTable(
  "content_item_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contentItemId: uuid("content_item_id")
      .notNull()
      .references(() => contentItems.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    actionType: contentItemAuditActionEnum("action_type").notNull(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes"),
  },
  (t) => ({
    itemIdx: index("content_item_audit_item_idx").on(t.contentItemId),
    actorIdx: index("content_item_audit_actor_idx").on(t.actorUserId),
    occurredIdx: index("content_item_audit_occurred_idx").on(t.occurredAt),
  }),
);

export type ContentItemAudit = typeof contentItemAudit.$inferSelect;
export type NewContentItemAudit = typeof contentItemAudit.$inferInsert;

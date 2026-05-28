// Stage F.5 — server: load the action rows of one session plus the joined
// content_item / topic data needed by the insight engine. Keeps the SQL in
// one place so trainer / mock / diagnostic result pages share the loader.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Module, OutcomeClassification } from "@/db/enums";
import type { SessionContext, SessionActionForInsight } from "./insights";

type ContextRow = {
  classification: OutcomeClassification;
  time_spent_seconds: number;
  target_seconds: number | null;
  primary_topic_group_slug: string | null;
  primary_topic_group_name: string | null;
};

/**
 * Hydrate a session into the shape the insight engine needs. The topic-group
 * column is the level-1 ancestor of `content_item.primary_topic_id` (level-1
 * topics return themselves via COALESCE).
 */
export async function loadSessionContextForInsight(
  sessionId: string,
  context: "pacing_trainer" | "mock" | "diagnostic",
  module: Module | null,
): Promise<SessionContext> {
  const rows = await db.execute(sql`
    WITH topic_groups AS (
      SELECT t.id AS topic_id,
             COALESCE(p.id, t.id)   AS group_id,
             COALESCE(p.slug, t.slug) AS group_slug,
             COALESCE(p.name, t.name) AS group_name
        FROM topic t
        LEFT JOIN topic p ON p.id = t.parent_id AND p.level = 1
    )
    SELECT a.outcome_classification AS classification,
           a.time_spent_seconds      AS time_spent_seconds,
           civ.target_seconds        AS target_seconds,
           tg.group_slug             AS primary_topic_group_slug,
           tg.group_name             AS primary_topic_group_name
      FROM action a
      JOIN content_item_version civ ON civ.id = a.content_item_version_id
      JOIN content_item ci          ON ci.id  = a.content_item_id
      LEFT JOIN topic_groups tg     ON tg.topic_id = ci.primary_topic_id
     WHERE a.context_session_id = ${sessionId}
     ORDER BY a.occurred_at ASC
  `);

  const perAction: SessionActionForInsight[] = rows.rows.map((r) => {
    const row = r as unknown as ContextRow;
    return {
      classification: row.classification,
      timeSpentSeconds: Number(row.time_spent_seconds),
      targetSeconds: Number(row.target_seconds ?? 0),
      primaryTopicGroupSlug: row.primary_topic_group_slug,
      primaryTopicGroupName: row.primary_topic_group_name,
    };
  });

  return { context, module, perAction };
}

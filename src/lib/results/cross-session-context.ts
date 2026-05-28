// Stage G.1 — server: load the action shape for the last N completed
// sessions of the same context type, plus the current session. Used by
// the LLM cross-session insight provider.
//
// Read-only. Bounded result size: lookback × roughly 50 actions per session
// is the upper bound seen in practice (mock sessions). The provider trims
// further as needed for prompt token budgets.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pgUuidArray } from "@/lib/db/pg-array";
import type { Module } from "@/db/enums";
import type {
  SessionContext,
  SessionActionForInsight,
} from "./insights";

export type PriorSessionForInsight = {
  sessionId: string;
  completedAt: Date;
  module: Module | null;
  perAction: SessionActionForInsight[];
};

export type CrossSessionContext = {
  current: SessionContext;
  prior: PriorSessionForInsight[];
};

const DEFAULT_LOOKBACK = 4;

export async function loadCrossSessionContext(args: {
  userId: string;
  currentSessionId: string;
  current: SessionContext;
  lookback?: number;
}): Promise<CrossSessionContext> {
  const lookback = args.lookback ?? DEFAULT_LOOKBACK;
  if (lookback <= 0) return { current: args.current, prior: [] };

  const sessionRows = await db.execute(sql`
    SELECT id::text         AS id,
           module::text     AS module,
           completed_at     AS completed_at
      FROM content_session
     WHERE user_id        = ${args.userId}
       AND context::text  = ${args.current.context}
       AND session_status = 'submitted'
       AND id            <> ${args.currentSessionId}
       AND completed_at IS NOT NULL
     ORDER BY completed_at DESC
     LIMIT ${lookback}
  `);

  if (sessionRows.rows.length === 0) {
    return { current: args.current, prior: [] };
  }

  const ids = sessionRows.rows.map((r) => String(r.id));
  // Single fan-out query: pull actions for all selected sessions at once.
  const actionRows = await db.execute(sql`
    WITH topic_groups AS (
      SELECT t.id AS topic_id,
             COALESCE(p.id, t.id)     AS group_id,
             COALESCE(p.slug, t.slug) AS group_slug,
             COALESCE(p.name, t.name) AS group_name
        FROM topic t
        LEFT JOIN topic p ON p.id = t.parent_id AND p.level = 1
    )
    SELECT a.context_session_id::text  AS session_id,
           a.outcome_classification    AS classification,
           a.time_spent_seconds        AS time_spent_seconds,
           civ.target_seconds          AS target_seconds,
           tg.group_slug               AS primary_topic_group_slug,
           tg.group_name               AS primary_topic_group_name,
           a.occurred_at               AS occurred_at
      FROM action a
      JOIN content_item_version civ ON civ.id = a.content_item_version_id
      JOIN content_item ci          ON ci.id  = a.content_item_id
      LEFT JOIN topic_groups tg     ON tg.topic_id = ci.primary_topic_id
     WHERE a.context_session_id = ANY(${pgUuidArray(ids)})
     ORDER BY a.occurred_at ASC
  `);

  const bySession = new Map<string, SessionActionForInsight[]>();
  for (const r of actionRows.rows) {
    const sid = String(r.session_id);
    let list = bySession.get(sid);
    if (!list) {
      list = [];
      bySession.set(sid, list);
    }
    list.push({
      classification: r.classification as SessionActionForInsight["classification"],
      timeSpentSeconds: Number(r.time_spent_seconds),
      targetSeconds: Number(r.target_seconds ?? 0),
      primaryTopicGroupSlug: r.primary_topic_group_slug
        ? String(r.primary_topic_group_slug)
        : null,
      primaryTopicGroupName: r.primary_topic_group_name
        ? String(r.primary_topic_group_name)
        : null,
    });
  }

  const prior: PriorSessionForInsight[] = sessionRows.rows.map((r) => {
    const id = String(r.id);
    const completedAt =
      r.completed_at instanceof Date ? r.completed_at : new Date(String(r.completed_at));
    return {
      sessionId: id,
      completedAt,
      module: r.module ? (String(r.module) as Module) : null,
      perAction: bySession.get(id) ?? [],
    };
  });

  return { current: args.current, prior };
}

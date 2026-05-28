// Stage F.5 — server: list every completed session the student has sat.
// Single aggregated query: session row LEFT JOIN per-classification counts.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Module, OutcomeClassification } from "@/db/enums";

export const HISTORY_LIMIT = 100;

export type HistoryRow = {
  id: string;
  context: "pacing_trainer" | "mock" | "diagnostic" | "drill";
  module: Module | null;
  startedAt: Date;
  completedAt: Date | null;
  sessionStatus: "submitted" | "expired";
  rawScore: number | null;
  totalTimeSeconds: number | null;
  byClassification: Partial<Record<OutcomeClassification, number>>;
};

export async function loadHistoryForUser(userId: string): Promise<HistoryRow[]> {
  const rows = await db.execute(sql`
    SELECT cs.id              AS id,
           cs.context::text   AS context,
           cs.module::text    AS module,
           cs.started_at      AS started_at,
           cs.completed_at    AS completed_at,
           cs.session_status::text AS session_status,
           cs.raw_score       AS raw_score,
           cs.total_time_seconds AS total_time_seconds,
           COALESCE(
             jsonb_object_agg(a.outcome_classification, a.n)
               FILTER (WHERE a.outcome_classification IS NOT NULL),
             '{}'::jsonb
           ) AS by_class
      FROM content_session cs
      LEFT JOIN (
        SELECT context_session_id,
               outcome_classification::text AS outcome_classification,
               count(*)::int AS n
          FROM action
         GROUP BY context_session_id, outcome_classification
      ) a ON a.context_session_id = cs.id
     WHERE cs.user_id = ${userId}
       AND cs.session_status IN ('submitted', 'expired')
     GROUP BY cs.id
     ORDER BY cs.started_at DESC
     LIMIT ${HISTORY_LIMIT}
  `);

  return rows.rows.map((r) => {
    const byClassRaw = (r.by_class as Record<string, number> | null) ?? {};
    const byClassification: Partial<Record<OutcomeClassification, number>> = {};
    for (const [k, v] of Object.entries(byClassRaw)) {
      byClassification[k as OutcomeClassification] = Number(v);
    }
    return {
      id: String(r.id),
      context: String(r.context) as HistoryRow["context"],
      module: r.module ? (String(r.module) as Module) : null,
      startedAt: new Date(String(r.started_at)),
      completedAt: r.completed_at ? new Date(String(r.completed_at)) : null,
      sessionStatus: String(r.session_status) as HistoryRow["sessionStatus"],
      rawScore: r.raw_score === null ? null : Number(r.raw_score),
      totalTimeSeconds:
        r.total_time_seconds === null ? null : Number(r.total_time_seconds),
      byClassification,
    };
  });
}

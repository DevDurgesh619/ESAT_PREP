// Server: bulk-load rolling actions per (userId, module) and feed
// the pure compute-readiness function. One query covers every target module.
//
// Stage G.1 — the query now fetches the last `PROJECTION_FETCH_DAYS` of
// actions so we can additionally compute a 4-week forward projection per
// module. The current readiness still uses only the trailing 30 days; the
// extra history feeds `projectReadiness`.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Module } from "@/db/enums";
import { studentProfiles } from "@/db/schema/users";
import { eq } from "drizzle-orm";
import { pgTextArray } from "@/lib/db/pg-array";
import {
  computeReadinessForModule,
  type ReadinessResult,
  type ReadinessInput,
} from "./compute-readiness";
import {
  projectReadiness,
  type ProjectReadinessInput,
} from "./project-readiness";

export const READINESS_WINDOW_DAYS = 30;
// 4 weekly snapshots × 30-day rolling window = need at most 3 weeks + 30 days
// of history. Pad to 60 days for safety against clock drift.
export const PROJECTION_FETCH_DAYS = 60;

export async function loadReadinessForUser(userId: string): Promise<ReadinessResult[]> {
  const profile = await db
    .select({ targetModules: studentProfiles.targetModules })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId))
    .limit(1);
  const targetModules = (profile[0]?.targetModules ?? []) as Module[];
  if (targetModules.length === 0) return [];

  const rows = await db.execute(sql`
    SELECT ci.module::text       AS module,
           ci.difficulty_band    AS difficulty_band,
           a.outcome_classification AS outcome_classification,
           a.occurred_at         AS occurred_at
      FROM action a
      JOIN content_item ci ON ci.id = a.content_item_id
     WHERE a.user_id = ${userId}
       AND ci.module::text = ANY(${pgTextArray(targetModules)})
       AND a.occurred_at > now() - (INTERVAL '1 day' * ${PROJECTION_FETCH_DAYS})
  `);

  const now = new Date();
  const windowCutoff = new Date(now.getTime() - READINESS_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const byModuleAll: Record<string, ProjectReadinessInput[]> = {};
  const byModuleCurrent: Record<string, ReadinessInput[]> = {};
  for (const m of targetModules) {
    byModuleAll[m] = [];
    byModuleCurrent[m] = [];
  }
  for (const r of rows.rows) {
    const m = String(r.module);
    if (!byModuleAll[m]) continue;
    const occurredAt = r.occurred_at instanceof Date ? r.occurred_at : new Date(String(r.occurred_at));
    const input: ProjectReadinessInput = {
      module: m as Module,
      difficultyBand: r.difficulty_band as ReadinessInput["difficultyBand"],
      outcomeClassification: String(r.outcome_classification),
      occurredAt,
    };
    byModuleAll[m]!.push(input);
    if (occurredAt > windowCutoff) byModuleCurrent[m]!.push(input);
  }

  return targetModules.map((m) => {
    const current = computeReadinessForModule(m, byModuleCurrent[m]!);
    const projection = projectReadiness({
      module: m,
      actions: byModuleAll[m]!,
      now,
    });
    return { ...current, projection };
  });
}

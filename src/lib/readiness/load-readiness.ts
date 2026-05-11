// Server: bulk-load 30-day rolling actions per (userId, module) and feed
// the pure compute-readiness function. One query covers every target module.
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

export const READINESS_WINDOW_DAYS = 30;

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
           a.outcome_classification AS outcome_classification
      FROM action a
      JOIN content_item ci ON ci.id = a.content_item_id
     WHERE a.user_id = ${userId}
       AND ci.module::text = ANY(${pgTextArray(targetModules)})
       AND a.occurred_at > now() - (INTERVAL '1 day' * ${READINESS_WINDOW_DAYS})
  `);

  const byModule: Record<string, ReadinessInput[]> = {};
  for (const m of targetModules) byModule[m] = [];
  for (const r of rows.rows) {
    const m = String(r.module);
    if (!byModule[m]) continue;
    byModule[m].push({
      module: m as Module,
      difficultyBand: r.difficulty_band as ReadinessInput["difficultyBand"],
      outcomeClassification: String(r.outcome_classification),
    });
  }

  return targetModules.map((m) => computeReadinessForModule(m, byModule[m]!));
}

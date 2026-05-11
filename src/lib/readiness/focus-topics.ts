// JEE-aware "Focus areas your JEE prep doesn't cover" panel (spec §10.4).
//
// Returns top-N level-1 topic groups across the user's target modules where:
//   - at least one active item in that topic group has `jee_overlap='none'`
//   - the user's current readiness center for that module is below `target`
//
// Deduped, alphabetical, top N (default 3). For students whose
// parallel_curricula does NOT include 'jee_main'/'jee_advanced', the
// dashboard skips this panel entirely; this loader is still safe to call
// (returns []) but the call site should gate first.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pgTextArray } from "@/lib/db/pg-array";
import type { Module } from "@/db/enums";
import type { ReadinessResult } from "./compute-readiness";

export type FocusTopic = {
  topicId: string;
  name: string;
  slug: string;
  module: Module;
};

export const DEFAULT_TARGET_READINESS = 7.0;

export async function loadFocusTopicsForUser(args: {
  userId: string;
  targetModules: Module[];
  readiness: ReadinessResult[];
  topN?: number;
  target?: number;
}): Promise<FocusTopic[]> {
  const topN = args.topN ?? 3;
  const target = args.target ?? DEFAULT_TARGET_READINESS;

  // Modules where the user's centerScore is below target.
  const belowTargetModules: Module[] = args.readiness
    .filter((r) => r.centerScore !== null && r.centerScore < target)
    .map((r) => r.module);
  // If the user has zero data in a target module, still surface the panel
  // for that module — they need focus signal even without baseline data.
  const noDataModules: Module[] = args.readiness
    .filter((r) => r.centerScore === null)
    .map((r) => r.module);
  const consider = Array.from(new Set([...belowTargetModules, ...noDataModules])).filter(
    (m) => args.targetModules.includes(m),
  );
  if (consider.length === 0) return [];

  // Query: level-1 topic groups containing ≥1 active exam_item with
  // jee_overlap='none' whose module is in `consider`.
  const rows = await db.execute(sql`
    SELECT DISTINCT
           COALESCE(p.id, t.id)    AS group_id,
           COALESCE(p.name, t.name) AS group_name,
           COALESCE(p.slug, t.slug) AS group_slug,
           ci.module::text         AS module
      FROM content_item ci
      JOIN topic t ON t.id = ci.primary_topic_id
      LEFT JOIN topic p ON p.id = t.parent_id AND p.level = 1
     WHERE ci.module::text = ANY(${pgTextArray(consider)})
       AND ci.status = 'active'
       AND ci.item_type = 'exam_item'
       AND ci.current_version_id IS NOT NULL
       AND ci.jee_overlap = 'none'
     ORDER BY group_name
     LIMIT ${topN}
  `);

  return rows.rows.map((r) => ({
    topicId: String(r.group_id),
    name: String(r.group_name),
    slug: String(r.group_slug),
    module: String(r.module) as Module,
  }));
}

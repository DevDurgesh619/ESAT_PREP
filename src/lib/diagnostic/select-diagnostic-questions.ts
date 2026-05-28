// Diagnostic question selector. ~12 questions / 20 minutes.
//
// Per spec §11 + Stage E plan §4.6:
//   - 3 modules: m1, m2, plus a third rotated from {bio, chem, phys}.
//   - Anchor items (content_item.diagnostic_anchor=true) preferred — they
//     are the cross-cohort comparability backbone.
//   - Fillers: random from the same modules, excluding anchors already drawn.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pgTextArray } from "@/lib/db/pg-array";
import type { Module } from "@/db/enums";
import { EXCLUDE_TEST_FIXTURES_BARE } from "@/lib/content/test-fixture-filter";

export const DIAGNOSTIC_TARGET_TOTAL = 12;
export const DIAGNOSTIC_TIME_SECONDS = 20 * 60;

export type SelectedDiagnosticQuestion = {
  contentItemId: string;
  contentItemVersionId: string;
  module: Module;
  isAnchor: boolean;
};

const ROTATING_MODULES: Module[] = ["bio", "chem", "phys"];

function pickRotatedThirdModule(seedDate = new Date()): Module {
  // Day-bucket rotation so the third module is stable for 24h.
  const dayBucket = Math.floor(seedDate.getTime() / 86_400_000);
  return ROTATING_MODULES[dayBucket % ROTATING_MODULES.length]!;
}

export async function selectDiagnosticQuestions(
  now = new Date(),
): Promise<SelectedDiagnosticQuestion[]> {
  const thirdModule = pickRotatedThirdModule(now);
  const modules: Module[] = ["m1", "m2", thirdModule];

  // Anchors (capped at 3 per module).
  const anchorRows = await db.execute(sql`
    SELECT id AS content_item_id,
           current_version_id AS content_item_version_id,
           module::text AS module
      FROM content_item
     WHERE module::text = ANY(${pgTextArray(modules)})
       AND diagnostic_anchor = true
       AND status = 'active'
       AND item_type = 'exam_item'
       AND current_version_id IS NOT NULL
       ${EXCLUDE_TEST_FIXTURES_BARE}
     ORDER BY module, random()
  `);
  // Cap to 3 per module.
  const anchors: SelectedDiagnosticQuestion[] = [];
  const perModule: Record<string, number> = {};
  for (const r of anchorRows.rows) {
    const m = String(r.module);
    if ((perModule[m] ?? 0) >= 3) continue;
    anchors.push({
      contentItemId: String(r.content_item_id),
      contentItemVersionId: String(r.content_item_version_id),
      module: m as Module,
      isAnchor: true,
    });
    perModule[m] = (perModule[m] ?? 0) + 1;
  }

  // Fillers: random items from the same modules, excluding the anchor IDs.
  const need = Math.max(0, DIAGNOSTIC_TARGET_TOTAL - anchors.length);
  const anchorIds = anchors.map((a) => a.contentItemId);
  const fillerRows =
    need === 0
      ? { rows: [] as Record<string, unknown>[] }
      : await db.execute(sql`
          SELECT id AS content_item_id,
                 current_version_id AS content_item_version_id,
                 module::text AS module
            FROM content_item
           WHERE module::text = ANY(${pgTextArray(modules)})
             AND status = 'active'
             AND item_type = 'exam_item'
             AND current_version_id IS NOT NULL
             ${EXCLUDE_TEST_FIXTURES_BARE}
             AND ${
               anchorIds.length === 0
                 ? sql`true`
                 : sql`id != ALL(${sql.raw(`ARRAY[${anchorIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})`
             }
           ORDER BY random()
           LIMIT ${need}
        `);
  const fillers: SelectedDiagnosticQuestion[] = fillerRows.rows.map((r) => ({
    contentItemId: String(r.content_item_id),
    contentItemVersionId: String(r.content_item_version_id),
    module: String(r.module) as Module,
    isAnchor: false,
  }));

  // Light shuffle for the final order.
  const all = [...anchors, ...fillers];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

// Diagnostic question selector. ~12 questions / 20 minutes.
//
// The student picks their modules on /diagnostic/start. Maths 1 is the only
// always-required ESAT module; the student adds the others they're most
// likely to face. Selector receives that picked list and only draws from it
// — no daily rotation, no irrelevant modules.
//
// Anchor items (content_item.diagnostic_anchor = true) are preferred — they
// are the cross-cohort comparability backbone. Fillers come from the same
// picked modules.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { pgTextArray } from "@/lib/db/pg-array";
import { MODULES, type Module } from "@/db/enums";
import { EXCLUDE_TEST_FIXTURES_BARE } from "@/lib/content/test-fixture-filter";

export const DIAGNOSTIC_TARGET_TOTAL = 12;
export const DIAGNOSTIC_TIME_SECONDS = 20 * 60;

export type SelectedDiagnosticQuestion = {
  contentItemId: string;
  contentItemVersionId: string;
  module: Module;
  isAnchor: boolean;
};

export class DiagnosticModuleSelectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DiagnosticModuleSelectionError";
  }
}

/**
 * Normalize + validate a list of picked modules.
 *   - Maths 1 is always required.
 *   - 1–3 modules total (the student picks up to 2 alongside M1).
 *   - Every entry must be a real Module.
 * Returns a de-duplicated module list with m1 always first.
 */
export function normalizeDiagnosticModules(picked: unknown): Module[] {
  if (!Array.isArray(picked)) {
    throw new DiagnosticModuleSelectionError("modules must be an array");
  }
  const seen = new Set<Module>();
  for (const m of picked) {
    if (typeof m !== "string" || !(MODULES as readonly string[]).includes(m)) {
      throw new DiagnosticModuleSelectionError(`invalid module: ${String(m)}`);
    }
    seen.add(m as Module);
  }
  // m1 is compulsory: always include.
  seen.add("m1");
  if (seen.size > 3) {
    throw new DiagnosticModuleSelectionError(
      "pick at most 2 modules besides Maths 1",
    );
  }
  // Stable order: m1 first, then the rest in MODULES order.
  const ordered: Module[] = [];
  for (const m of MODULES) if (seen.has(m)) ordered.push(m);
  return ordered;
}

export async function selectDiagnosticQuestions(
  modules: Module[],
): Promise<SelectedDiagnosticQuestion[]> {
  if (modules.length === 0) {
    throw new DiagnosticModuleSelectionError(
      "selectDiagnosticQuestions requires at least one module",
    );
  }
  // Anchor cap scales with module count so we never overflow the target on
  // 1-module diagnostics (cap=12) while staying balanced for 3-module (cap=4).
  const perModuleCap = Math.ceil(DIAGNOSTIC_TARGET_TOTAL / modules.length);

  // Anchors first, capped per module.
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
  const anchors: SelectedDiagnosticQuestion[] = [];
  const anchorPerModule: Record<string, number> = {};
  for (const r of anchorRows.rows) {
    const m = String(r.module);
    if ((anchorPerModule[m] ?? 0) >= perModuleCap) continue;
    anchors.push({
      contentItemId: String(r.content_item_id),
      contentItemVersionId: String(r.content_item_version_id),
      module: m as Module,
      isAnchor: true,
    });
    anchorPerModule[m] = (anchorPerModule[m] ?? 0) + 1;
  }

  // Fillers: random items from the same picked modules, excluding anchors.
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

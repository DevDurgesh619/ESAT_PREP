// End-to-end sanity check for the dev fixture dataset. Calls the trainer,
// mock, and diagnostic selectors directly with the sentinel user (no
// actions, so anti-repetition is moot) and prints what the selectors
// return.
//
//   pnpm tsx scripts/verify-dev-fixtures.ts
//
// Reports row counts per module + difficulty / JEE / anchor distribution,
// then probes each selector and confirms it returns a sensible result.
import "./load-env";
import { Pool } from "pg";
import { selectPracticeQuestions } from "@/lib/practice/select-questions";
import { selectMockQuestions } from "@/lib/mock/select-mock-questions";
import {
  selectDiagnosticQuestions,
  DIAGNOSTIC_TARGET_TOTAL,
} from "@/lib/diagnostic/select-diagnostic-questions";
import { MOCK_TOTAL_QUESTIONS } from "@/lib/mock/select-mock-questions";
import type { Module } from "@/db/enums";

const SENTINEL_USER_ID = "00000000-0000-0000-0000-000000000000";
const MODULES: Module[] = ["m1", "m2", "phys", "bio", "chem"];

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL not set");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  console.log("# Dev fixture inventory\n");
  const { rows: invRows } = await pool.query<{
    module: string;
    n: string;
    easy: string;
    medium: string;
    hard: string;
    full: string;
    partial: string;
    none: string;
    anchors: string;
  }>(
    `SELECT module::text AS module,
            count(*)::text AS n,
            sum((difficulty_band='easy')::int)::text   AS easy,
            sum((difficulty_band='medium')::int)::text AS medium,
            sum((difficulty_band='hard')::int)::text   AS hard,
            sum((jee_overlap='full')::int)::text       AS full,
            sum((jee_overlap='partial')::int)::text    AS partial,
            sum((jee_overlap='none')::int)::text       AS none,
            sum((diagnostic_anchor)::int)::text        AS anchors
       FROM content_item
      WHERE external_id LIKE 'dev_fixture_%'
      GROUP BY module
      ORDER BY module`,
  );
  for (const r of invRows) {
    console.log(
      `  ${r.module.padEnd(5)} n=${r.n.padStart(3)}  diff=${r.easy}/${r.medium}/${r.hard}  jee=${r.full}/${r.partial}/${r.none}  anchors=${r.anchors}`,
    );
  }

  console.log("\n# Trainer selector — 10 questions per module");
  for (const m of MODULES) {
    const res = await selectPracticeQuestions(SENTINEL_USER_ID, m, 10);
    console.log(
      `  ${m.padEnd(5)} served=${res.servedCount}  poolSize=${res.poolSize}  exhausted=${res.poolExhausted}`,
    );
  }

  console.log(`\n# Mock selector — target ${MOCK_TOTAL_QUESTIONS} questions per module`);
  for (const m of MODULES) {
    const res = await selectMockQuestions(SENTINEL_USER_ID, m);
    const dist = { easy: 0, medium: 0, hard: 0, unrated: 0 };
    for (const q of res.questions) dist[q.difficultyBand]++;
    const groups = new Set(res.questions.map((q) => q.level1GroupId)).size;
    const maxPerGroup = Math.max(
      ...Array.from(
        res.questions
          .reduce((map, q) => {
            map.set(q.level1GroupId, (map.get(q.level1GroupId) ?? 0) + 1);
            return map;
          }, new Map<string, number>())
          .values(),
      ),
    );
    console.log(
      `  ${m.padEnd(5)} returned=${res.questions.length}  diff=${dist.easy}/${dist.medium}/${dist.hard}/${dist.unrated}  groups=${groups}  maxPerGroup=${maxPerGroup}  substitutions=${res.substitutionCount}  poolSize=${res.poolSize}`,
    );
  }

  console.log(`\n# Diagnostic selector — target ${DIAGNOSTIC_TARGET_TOTAL} questions across m1+m2+phys`);
  const diag = await selectDiagnosticQuestions(["m1", "m2", "phys"]);
  const byModule: Record<string, { total: number; anchors: number }> = {};
  for (const q of diag) {
    const b = (byModule[q.module] ??= { total: 0, anchors: 0 });
    b.total++;
    if (q.isAnchor) b.anchors++;
  }
  console.log(`  total returned=${diag.length}, anchors=${diag.filter((q) => q.isAnchor).length}`);
  for (const [m, b] of Object.entries(byModule)) {
    console.log(`    ${m.padEnd(5)} total=${b.total}  anchors=${b.anchors}`);
  }

  await pool.end();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

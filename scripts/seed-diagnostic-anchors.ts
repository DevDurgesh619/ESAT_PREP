// Mark a small number of existing items as `diagnostic_anchor=true` per
// module — the cross-cohort comparability backbone for the free diagnostic
// (spec §11). Idempotent: re-running with the same module/count is a no-op
// when the requested anchors already exist.
//
// Usage:
//   pnpm tsx scripts/seed-diagnostic-anchors.ts                # 3 per module across all 5
//   pnpm tsx scripts/seed-diagnostic-anchors.ts m1 m2          # 3 per listed module
//
// Selection rule: pick the first N active items per module (ordered by
// external_id then id) so re-runs are stable. Updates `diagnostic_anchor`
// in-place via UPDATE — content_item is mutable; only Action and the
// sentinel user are immutable.
import "./load-env";
import { Pool } from "pg";

const PER_MODULE = 3;
const ALL_MODULES = ["m1", "m2", "bio", "chem", "phys"] as const;

async function main() {
  const requested = process.argv.slice(2).filter(Boolean);
  const modules = requested.length === 0 ? Array.from(ALL_MODULES) : requested;
  for (const m of modules) {
    if (!ALL_MODULES.includes(m as (typeof ALL_MODULES)[number])) {
      throw new Error(`Unknown module: ${m}`);
    }
  }
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL not set");
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  for (const m of modules) {
    const { rows } = await pool.query<{ id: string; external_id: string | null }>(
      `SELECT id, external_id
         FROM content_item
        WHERE module = $1
          AND status = 'active'
          AND item_type = 'exam_item'
          AND current_version_id IS NOT NULL
        ORDER BY external_id NULLS LAST, id
        LIMIT $2`,
      [m, PER_MODULE],
    );
    if (rows.length === 0) {
      console.log(`[${m}] no eligible items found — skipping`);
      continue;
    }
    const ids = rows.map((r) => r.id);
    const result = await pool.query(
      `UPDATE content_item
          SET diagnostic_anchor = true
        WHERE id = ANY($1::uuid[])
          AND diagnostic_anchor = false`,
      [ids],
    );
    console.log(
      `[${m}] flagged ${result.rowCount}/${rows.length} items as diagnostic_anchor (${rows.map((r) => r.external_id ?? r.id.slice(0, 8)).join(", ")})`,
    );
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

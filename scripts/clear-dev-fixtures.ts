// Delete ONLY dev_fixture_* content rows, preserving every other ContentItem
// (ENGAA imports, test-short-timer fixture, future seeded items).
//
//   pnpm tsx scripts/clear-dev-fixtures.ts
//
// Walks the FK dependents first (action / content_set / sessions) the same
// way tests/e2e/helpers.ts clearEngaaContent does. Dev-only: refuses to run
// when NODE_ENV='production'.
import "./load-env";
import { Pool } from "pg";

const PREFIX = "dev_fixture_%";

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "scripts/clear-dev-fixtures.ts refuses to run with NODE_ENV='production'.",
    );
  }
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL not set");
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  // The action table has BEFORE DELETE / UPDATE triggers blocking mutation
  // (spec §2.12 — append-only). Drop and restore the same way the e2e
  // helper does.
  await pool.query(`DROP TRIGGER IF EXISTS action_no_delete ON action`);
  await pool.query(`DROP TRIGGER IF EXISTS action_no_update ON action`);
  try {
    const actionRes = await pool.query(
      `DELETE FROM action
        WHERE content_item_id IN (
          SELECT id FROM content_item WHERE external_id LIKE $1
        )`,
      [PREFIX],
    );

    const { rows: setRows } = await pool.query<{ content_set_id: string }>(
      `SELECT DISTINCT content_set_id FROM content_set_item
        WHERE content_item_id IN (
          SELECT id FROM content_item WHERE external_id LIKE $1
        )`,
      [PREFIX],
    );

    let sessions = 0;
    let setItems = 0;
    let sets = 0;
    for (const r of setRows) {
      await pool.query(
        `DELETE FROM session_event WHERE session_id IN (
           SELECT id FROM content_session WHERE content_set_id = $1
         )`,
        [r.content_set_id],
      );
      await pool.query(
        `DELETE FROM diagnostic_submission WHERE diagnostic_session_id IN (
           SELECT id FROM content_session WHERE content_set_id = $1
         )`,
        [r.content_set_id],
      );
      const s = await pool.query(`DELETE FROM content_session WHERE content_set_id = $1`, [r.content_set_id]);
      const si = await pool.query(`DELETE FROM content_set_item WHERE content_set_id = $1`, [r.content_set_id]);
      const cs = await pool.query(`DELETE FROM content_set WHERE id = $1`, [r.content_set_id]);
      sessions += s.rowCount ?? 0;
      setItems += si.rowCount ?? 0;
      sets += cs.rowCount ?? 0;
    }

    // content_item_version cascades from content_item.
    const itemRes = await pool.query(
      `DELETE FROM content_item WHERE external_id LIKE $1`,
      [PREFIX],
    );

    console.log(`deleted: actions=${actionRes.rowCount ?? 0}, sets=${sets}, set_items=${setItems}, content_sessions=${sessions}, content_items=${itemRes.rowCount ?? 0}`);
  } finally {
    await pool.query(`CREATE TRIGGER action_no_delete BEFORE DELETE ON action
                      FOR EACH ROW EXECUTE FUNCTION action_no_mutation()`);
    await pool.query(`CREATE TRIGGER action_no_update BEFORE UPDATE ON action
                      FOR EACH ROW EXECUTE FUNCTION action_no_mutation()`);
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

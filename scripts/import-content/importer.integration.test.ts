// Integration test: runs the actual importer against the real ENGAA CSV.
//
// Default behavior: TEST RUNS. Fails loudly if the database isn't reachable.
// Opt out only via SKIP_DB_TESTS=1 (for known-no-DB CI contexts). Silent
// skipping would erode the proof-of-correctness for the entire stage.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { writeFileSync, mkdtempSync, copyFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentItems, contentItemVersions } from "@/db/schema/content";
import { users } from "@/db/schema/users";
import { hashEmail } from "@/lib/email-hash";
import { encryptEmail } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { parseCsvFile } from "./parser";
import { importRows } from "./importer";

const REAL_CSV = "content/questions/engaa_2023_section_1.csv";

const SKIP = process.env.SKIP_DB_TESTS === "1";
const itOrSkip = SKIP ? it.skip : it;

const TEST_EMAIL = `import-tester+${Date.now()}@example.com`;
let importerUserId: string;

async function ensureImporter(): Promise<string> {
  // Find-or-create a deterministic test user to attribute version authorship to.
  const eh = hashEmail(TEST_EMAIL);
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.emailHash, eh)).limit(1);
  if (existing[0]) return existing[0].id;
  const passwordHash = await hashPassword("twelvechars1!extra");
  const [row] = await db
    .insert(users)
    .values({
      emailHash: eh,
      emailEncrypted: encryptEmail(TEST_EMAIL),
      passwordHash,
      displayName: "Import Tester",
      role: "admin",
      status: "active",
      privacyPolicyAcceptedAt: new Date(),
    })
    .returning({ id: users.id });
  return row!.id;
}

async function clearImportedRows(): Promise<void> {
  // We restrict to ENGAA externalIds so other tests' data isn't affected.
  // ContentSets created by mock/diagnostic tests reference these items via
  // content_set_item with onDelete=restrict — walk dependents first.
  const setRows = await db.execute(sql`
    SELECT DISTINCT content_set_id
      FROM content_set_item
     WHERE content_item_id IN (
       SELECT id FROM content_item WHERE external_id LIKE 'engaa_2023_s1_q%'
     )
  `);
  for (const r of setRows.rows) {
    const setId = String(r.content_set_id);
    await db.execute(sql`DELETE FROM session_event WHERE session_id IN (SELECT id FROM content_session WHERE content_set_id = ${setId})`);
    await db.execute(sql`DELETE FROM diagnostic_submission WHERE diagnostic_session_id IN (SELECT id FROM content_session WHERE content_set_id = ${setId})`);
    await db.execute(sql`DELETE FROM content_session WHERE content_set_id = ${setId}`);
    await db.execute(sql`DELETE FROM content_set_item WHERE content_set_id = ${setId}`);
    await db.execute(sql`DELETE FROM content_set WHERE id = ${setId}`);
  }
  await db.execute(
    sql`DELETE FROM content_item WHERE external_id LIKE 'engaa_2023_s1_q%'`,
  );
}

beforeAll(async () => {
  if (SKIP) return;
  importerUserId = await ensureImporter();
  await clearImportedRows();
});

afterAll(async () => {
  if (SKIP) return;
  await clearImportedRows();
  // The user row is cheap to keep across runs; leave it in place.
});

describe("CSV importer — real ENGAA 2023 fixture", () => {
  itOrSkip("first import inserts 30 items + 30 v1 versions; 22 active / 8 qa_pending; all rights_review='pending'", async () => {
    const parse = parseCsvFile(REAL_CSV);
    expect(parse.errors).toEqual([]);
    expect(parse.rows).toHaveLength(30);

    const summary = await importRows(parse.rows, { importerUserId });
    expect({ ...summary, outcomes: undefined }).toMatchObject({
      inserted: 30, updated: 0, unchanged: 0, errored: 0,
    });

    const itemRows = await db
      .select({
        id: contentItems.id,
        externalId: contentItems.externalId,
        status: contentItems.status,
        rights: contentItems.rightsReviewStatus,
      })
      .from(contentItems);
    const engaa = itemRows.filter((r) => r.externalId?.startsWith("engaa_2023_s1_q"));
    expect(engaa).toHaveLength(30);

    const active = engaa.filter((r) => r.status === "active");
    const qaPending = engaa.filter((r) => r.status === "qa_pending");
    expect(active).toHaveLength(22);
    expect(qaPending).toHaveLength(8);

    const expectedQaPending = new Set([
      "engaa_2023_s1_q04", "engaa_2023_s1_q05", "engaa_2023_s1_q06",
      "engaa_2023_s1_q07", "engaa_2023_s1_q12", "engaa_2023_s1_q15",
      "engaa_2023_s1_q27", "engaa_2023_s1_q31",
    ]);
    expect(new Set(qaPending.map((r) => r.externalId))).toEqual(expectedQaPending);

    const allPending = engaa.every((r) => r.rights === "pending");
    expect(allPending).toBe(true);

    // 30 v1 versions, all is_current.
    const versionCounts = await db.execute(sql`
      SELECT count(*) as total,
             count(*) FILTER (WHERE is_current = true) as current_count,
             max(version_number) as max_version
        FROM content_item_version civ
        JOIN content_item ci ON ci.id = civ.content_item_id
       WHERE ci.external_id LIKE 'engaa_2023_s1_q%'
    `);
    expect(Number(versionCounts.rows[0]!.total)).toBe(30);
    expect(Number(versionCounts.rows[0]!.current_count)).toBe(30);
    expect(Number(versionCounts.rows[0]!.max_version)).toBe(1);
  });

  itOrSkip("re-running the same CSV is idempotent (0 inserted | 0 updated | 30 unchanged)", async () => {
    const parse = parseCsvFile(REAL_CSV);
    const summary = await importRows(parse.rows, { importerUserId });
    expect({ ...summary, outcomes: undefined }).toMatchObject({
      inserted: 0, updated: 0, unchanged: 30, errored: 0,
    });
  });

  itOrSkip("re-import with a changed question_body bumps version (v2 is_current; v1 not)", async () => {
    // Modify Q01's question_body in a tmp copy of the CSV.
    const tmp = mkdtempSync(join(tmpdir(), "esat-import-"));
    const tmpCsv = join(tmp, "modified.csv");
    copyFileSync(REAL_CSV, tmpCsv);
    const raw = readFileSync(tmpCsv, "utf8");
    // First occurrence of "The surface area of a solid sphere" is in Q1's body.
    const modified = raw.replace(
      "The surface area of a solid sphere",
      "[modified-for-test] The surface area of a solid sphere",
    );
    writeFileSync(tmpCsv, modified);

    const parse = parseCsvFile(tmpCsv);
    const summary = await importRows(parse.rows, { importerUserId });
    expect(summary.inserted).toBe(0);
    expect(summary.updated).toBe(1);
    expect(summary.unchanged).toBe(29);
    expect(summary.errored).toBe(0);

    // Verify v1 → not current; v2 → current.
    const q01 = await db
      .select({ id: contentItems.id })
      .from(contentItems)
      .where(eq(contentItems.externalId, "engaa_2023_s1_q01"))
      .limit(1);
    const id = q01[0]!.id;
    const versions = await db
      .select()
      .from(contentItemVersions)
      .where(eq(contentItemVersions.contentItemId, id));
    expect(versions).toHaveLength(2);
    const current = versions.filter((v) => v.isCurrent);
    expect(current).toHaveLength(1);
    expect(current[0]!.versionNumber).toBe(2);
    const v1 = versions.find((v) => v.versionNumber === 1)!;
    expect(v1.isCurrent).toBe(false);
  });

  itOrSkip("re-import with a non-versioned change does NOT bump version", async () => {
    // Modify difficulty_band on Q01. After the previous test we're at v2.
    const tmp = mkdtempSync(join(tmpdir(), "esat-import-"));
    const tmpCsv = join(tmp, "modified.csv");
    copyFileSync(REAL_CSV, tmpCsv);
    const raw = readFileSync(tmpCsv, "utf8");
    // Re-apply the question_body change so the CSV still represents what's in DB
    // for Q01's versioned fields. Then change Q01's difficulty_band only.
    let modified = raw.replace(
      "The surface area of a solid sphere",
      "[modified-for-test] The surface area of a solid sphere",
    );
    modified = modified.replace(
      "engaa_2023_s1_q01,exam_item,m1,m1.geometry.perimeter_area_volume_formulae,\"m1.algebra.rearranging_formulae,m1.number.surds_and_exact_calculations\",easy,",
      "engaa_2023_s1_q01,exam_item,m1,m1.geometry.perimeter_area_volume_formulae,\"m1.algebra.rearranging_formulae,m1.number.surds_and_exact_calculations\",hard,",
    );
    writeFileSync(tmpCsv, modified);

    const parse = parseCsvFile(tmpCsv);
    const summary = await importRows(parse.rows, { importerUserId });
    // Q01: unchanged versioned fields → unchanged result; difficulty_band updated in place.
    // Other 29 rows: also unchanged.
    expect(summary.inserted).toBe(0);
    expect(summary.updated).toBe(0);
    expect(summary.unchanged).toBe(30);

    const q01 = await db
      .select({ id: contentItems.id, difficultyBand: contentItems.difficultyBand })
      .from(contentItems)
      .where(eq(contentItems.externalId, "engaa_2023_s1_q01"))
      .limit(1);
    expect(q01[0]!.difficultyBand).toBe("hard");

    const versionCount = await db
      .select({ id: contentItemVersions.id })
      .from(contentItemVersions)
      .where(eq(contentItemVersions.contentItemId, q01[0]!.id));
    expect(versionCount).toHaveLength(2); // still 2; not bumped
  });

  itOrSkip("rejects a row with an unknown primary topic slug; rest of batch imports", async () => {
    await clearImportedRows();
    const parse = parseCsvFile(REAL_CSV);
    // Mutate the first row's primary topic slug to something nonexistent.
    parse.rows[0]!.primary_topic_slug = "m1.does_not_exist.foo";
    const summary = await importRows(parse.rows, { importerUserId });
    expect(summary.errored).toBe(1);
    expect(summary.inserted).toBe(29);
    expect(summary.outcomes.find((o) => o.result === "errored")?.externalId).toBe(
      "engaa_2023_s1_q01",
    );
  });
});

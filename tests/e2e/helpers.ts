import { Pool } from "pg";
import { hashEmail } from "../../src/lib/email-hash";

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ?? "postgres://esat:esat_dev@localhost:5432/esat",
});

export async function pgQuery<T extends Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const { rows } = await pool.query<T>(sql, params);
  return rows;
}

export async function promoteToAdmin(email: string): Promise<void> {
  const eh = hashEmail(email);
  await pool.query(`UPDATE "user" SET role='admin' WHERE email_hash=$1`, [eh]);
}

export async function importEngaaFixture(): Promise<void> {
  // Run the import via tsx as a child process so the test mirrors the CLI path.
  const { spawnSync } = await import("node:child_process");
  const result = spawnSync(
    "tsx",
    ["scripts/import-content/index.ts", "content/questions/engaa_2023_section_1.csv"],
    { stdio: "pipe" },
  );
  if (result.status !== 0) {
    throw new Error(
      `import failed: status=${result.status}\n${result.stdout?.toString() ?? ""}\n${result.stderr?.toString() ?? ""}`,
    );
  }
}

export async function clearEngaaContent(): Promise<void> {
  // Action rows reference content_item via FK and cannot be DELETEd while
  // the append-only trigger is in place. Drop the triggers, cascade through
  // the actions, then restore. Test-only — never in production.
  await pool.query(`DROP TRIGGER IF EXISTS action_no_delete ON action`);
  await pool.query(`DROP TRIGGER IF EXISTS action_no_update ON action`);
  try {
    await pool.query(`
      DELETE FROM action
       WHERE content_item_id IN (
         SELECT id FROM content_item WHERE external_id LIKE 'engaa_2023_s1_q%'
       )`);
    await pool.query(`DELETE FROM content_item WHERE external_id LIKE 'engaa_2023_s1_q%'`);
  } finally {
    await pool.query(`CREATE TRIGGER action_no_delete BEFORE DELETE ON action
                      FOR EACH ROW EXECUTE FUNCTION action_no_mutation()`);
    await pool.query(`CREATE TRIGGER action_no_update BEFORE UPDATE ON action
                      FOR EACH ROW EXECUTE FUNCTION action_no_mutation()`);
  }
}

/**
 * Read the most recent dev_email_outbox row for a given email + purpose.
 * Returns the verification or reset URL extracted from metadata.
 */
export async function latestDevEmailUrl(
  toEmail: string,
  purpose: "email_verification" | "password_reset",
): Promise<string | null> {
  const urlField =
    purpose === "email_verification" ? "verification_url" : "reset_url";
  const { rows } = await pool.query<{ url: string | null }>(
    `SELECT metadata->>'${urlField}' AS url
       FROM dev_email_outbox
      WHERE to_email = $1 AND metadata->>'type' = $2
      ORDER BY sent_at DESC
      LIMIT 1`,
    [toEmail, purpose],
  );
  return rows[0]?.url ?? null;
}

export async function deleteUserByEmail(email: string): Promise<void> {
  const eh = hashEmail(email);
  // The action table has BEFORE DELETE/UPDATE triggers (spec §2.12 append-only).
  // For test cleanup we drop them, delete, and restore. Test-only — never run
  // against production. The cascade from "user" → action would otherwise
  // trip the trigger if a previous test left action rows behind.
  await pool.query(`DROP TRIGGER IF EXISTS action_no_delete ON action`);
  await pool.query(`DROP TRIGGER IF EXISTS action_no_update ON action`);
  try {
    await pool.query(`DELETE FROM "user" WHERE email_hash = $1`, [eh]);
    await pool.query(`DELETE FROM dev_email_outbox WHERE to_email = $1`, [email]);
  } finally {
    await pool.query(`CREATE TRIGGER action_no_delete BEFORE DELETE ON action
                      FOR EACH ROW EXECUTE FUNCTION action_no_mutation()`);
    await pool.query(`CREATE TRIGGER action_no_update BEFORE UPDATE ON action
                      FOR EACH ROW EXECUTE FUNCTION action_no_mutation()`);
  }
}

export async function fetchProfileByEmail(email: string): Promise<{
  target_modules: string[];
  onboarding_completed_at: string | null;
} | null> {
  const eh = hashEmail(email);
  const { rows } = await pool.query<{
    target_modules: string[];
    onboarding_completed_at: string | null;
  }>(
    `SELECT sp.target_modules, sp.onboarding_completed_at
       FROM student_profile sp
       JOIN "user" u ON u.id = sp.user_id
      WHERE u.email_hash = $1`,
    [eh],
  );
  return rows[0] ?? null;
}

export async function draftExistsForEmail(email: string): Promise<boolean> {
  const eh = hashEmail(email);
  const { rows } = await pool.query<{ exists: boolean }>(
    `SELECT EXISTS (
        SELECT 1 FROM onboarding_draft od
          JOIN "user" u ON u.id = od.user_id
         WHERE u.email_hash = $1
     ) AS exists`,
    [eh],
  );
  return rows[0]?.exists ?? false;
}

// Intentionally no closePool — the pg Pool is shared across spec files
// and self-drains on Node exit. Closing it in any one file's afterAll
// breaks subsequent files.

export async function ensureActiveOnboardedStudent(
  page: import("@playwright/test").Page,
  email: string,
  password: string,
): Promise<void> {
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "E2E Student");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.check('input[name="privacy_policy_accepted"]');
  await page.click('button[type="submit"]');
  await page.waitForURL("**/verify/pending");

  const verifyUrl = await latestDevEmailUrl(email, "email_verification");
  if (!verifyUrl) throw new Error("verification URL not found");
  await page.goto(verifyUrl);
  await page.waitForURL(/\/signin/);

  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/courses|\/dashboard/);

  // Fresh user — onboarding is incomplete. Sign-in may land on /dashboard
  // and the dashboard's own guard will redirect to /onboarding/courses, but
  // that redirect is not always observed before our URL check. Force it.
  if (!page.url().includes("/onboarding/courses")) {
    await page.goto("/onboarding/courses");
  }

  // Pick Cambridge H100 — required-only m1+m2+phys, no choice picks.
  await page.locator('label:has-text("Cambridge")').first().click();
  await page.waitForSelector('[data-testid="course-cambridge:H100"]');
  await page.locator('[data-testid="course-cambridge:H100"] input[type="checkbox"]').check();
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/context/);

  await page.selectOption('select[name="target_sitting"]', "oct_2026");
  await page.selectOption('select[name="current_year"]', "year_12");
  await page.fill('input[name="weekly_hours_available"]', "10");
  await page.selectOption('select[name="geography"]', "india");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/review/);

  await page.click('[data-testid="confirm-onboarding"]');
  await page.waitForURL(/\/dashboard/);
}

export async function getUserIdByEmail(email: string): Promise<string | null> {
  const eh = hashEmail(email);
  const rows = await pgQuery<{ id: string }>(
    `SELECT id FROM "user" WHERE email_hash = $1`,
    [eh],
  );
  return rows[0]?.id ?? null;
}

/**
 * Insert placeholder Action rows for every active item of the given module
 * in the user's 7-day window EXCEPT the listed externalIds. Used to
 * engineer pool exhaustion in the trainer.
 */
export async function fakeRecentActionsForUser(
  userId: string,
  module: string,
  excludeExternalIds: string[] = [],
): Promise<number> {
  const exclude = excludeExternalIds.length === 0
    ? "''"
    : excludeExternalIds.map((s) => `'${s.replace(/'/g, "''")}'`).join(",");
  const result = await pgQuery<{ count: string }>(
    `WITH targets AS (
       SELECT ci.id AS content_item_id, ci.current_version_id
         FROM content_item ci
        WHERE ci.module = $1
          AND ci.status = 'active'
          AND ci.item_type = 'exam_item'
          AND ci.current_version_id IS NOT NULL
          AND (ci.external_id IS NULL OR ci.external_id NOT IN (${exclude}))
     ),
     ins AS (
       INSERT INTO action (
         user_id, content_item_id, content_item_version_id, context, outcome,
         outcome_classification, time_spent_seconds, was_within_target
       )
       SELECT $2, t.content_item_id, t.current_version_id, 'free_practice',
              'correct', 'correct_fast', 30, true
         FROM targets t
       RETURNING 1
     )
     SELECT count(*)::text AS count FROM ins`,
    [module, userId],
  );
  return Number(result[0]?.count ?? 0);
}

/**
 * Drop the append-only trigger, wipe action rows for the user, and restore.
 * Test-only — never run against a production DB. The trigger is the
 * one created in drizzle/manual/0001_constraints.sql.
 */
export async function clearActionsForUser(userId: string): Promise<void> {
  await pgQuery("DROP TRIGGER IF EXISTS action_no_delete ON action");
  await pgQuery(`DELETE FROM action WHERE user_id = $1`, [userId]);
  await pgQuery(`CREATE TRIGGER action_no_delete BEFORE DELETE ON action
                 FOR EACH ROW EXECUTE FUNCTION action_no_mutation()`);
}

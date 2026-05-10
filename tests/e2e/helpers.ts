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
  await pool.query(`DELETE FROM content_item WHERE external_id LIKE 'engaa_2023_s1_q%'`);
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
  // Cascading FKs handle student_profile, onboarding_draft, auth_token, dev_email_outbox (via to_email).
  await pool.query(`DELETE FROM "user" WHERE email_hash = $1`, [eh]);
  await pool.query(`DELETE FROM dev_email_outbox WHERE to_email = $1`, [email]);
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

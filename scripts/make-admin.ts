// Promote an existing active user to role='admin'.
// Idempotent: re-running on an already-admin appends a "no-op" log row.
//
// Logs are persisted to scripts/admin_promotions.log (gitignored, append-only)
// as a paper trail outside "I remember running it." Email is hashed; raw email
// never lands in the log.
import "./load-env";
import { eq, sql } from "drizzle-orm";
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { hashEmail, normalizeEmail } from "@/lib/email-hash";

const LOG_PATH = resolve("scripts", "admin_promotions.log");

function appendLog(message: string): void {
  mkdirSync(dirname(LOG_PATH), { recursive: true });
  appendFileSync(LOG_PATH, message + "\n", { encoding: "utf8", flag: "a" });
}

async function main() {
  const args = process.argv.slice(2);
  const email = args[0];
  if (!email) {
    console.error("Usage: pnpm make-admin <email>");
    process.exit(2);
  }
  const normalized = normalizeEmail(email);
  const eh = hashEmail(normalized);
  const cmd = `pnpm make-admin ${email}`;
  const ts = new Date().toISOString();

  const rows = await db
    .select({ id: users.id, role: users.role, status: users.status })
    .from(users)
    .where(eq(users.emailHash, eh))
    .limit(1);
  const user = rows[0];

  if (!user) {
    appendLog(`${ts} not_found email_hash=${eh} cmd=${cmd}`);
    console.error(
      `No user with that email. Sign up + verify first, then re-run.`,
    );
    process.exit(1);
  }

  if (user.status !== "active") {
    appendLog(`${ts} refused_inactive email_hash=${eh} status=${user.status} cmd=${cmd}`);
    console.error(
      `User is ${user.status}. Refusing to promote a non-active user (verify email first).`,
    );
    process.exit(1);
  }

  if (user.role === "admin") {
    appendLog(`${ts} already_admin email_hash=${eh} user_id=${user.id} cmd=${cmd}`);
    console.log(`User is already admin. No change.`);
    process.exit(0);
  }

  await db
    .update(users)
    .set({ role: "admin", updatedAt: sql`now()` })
    .where(eq(users.id, user.id));

  appendLog(
    `${ts} promoted email_hash=${eh} user_id=${user.id} from_role=${user.role} to_role=admin cmd=${cmd}`,
  );
  console.log(`Promoted user ${user.id} to admin.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

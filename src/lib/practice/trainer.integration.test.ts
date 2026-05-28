// Stage G.1 — verifies `trainer_complete` is an accepted ReplanReason and
// that `replanForUser` runs cleanly through it. The full trainer-state-
// machine path is covered by tests/e2e/pacing-trainer.spec.ts; this test
// pins the contract that the new enum value works end-to-end against a
// real DB without throwing.
//
// Default: TEST RUNS. Skip via SKIP_DB_TESTS=1.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, studentProfiles } from "@/db/schema/users";
import { curriculumTasks } from "@/db/schema/curriculum";
import { hashEmail } from "@/lib/email-hash";
import { encryptEmail } from "@/lib/crypto";
import { hashPassword } from "@/lib/password";
import { replanForUser } from "@/lib/curriculum/replan";

const SKIP = process.env.SKIP_DB_TESTS === "1";
const itOrSkip = SKIP ? it.skip : it;

const TEST_EMAIL = `trainer-replan+${Date.now()}@example.com`;
let userId: string;

beforeAll(async () => {
  if (SKIP) return;
  const eh = hashEmail(TEST_EMAIL);
  const passwordHash = await hashPassword("twelvechars1!extra");
  const [u] = await db
    .insert(users)
    .values({
      emailHash: eh,
      emailEncrypted: encryptEmail(TEST_EMAIL),
      passwordHash,
      displayName: "Replan Tester",
      role: "student",
      status: "active",
      privacyPolicyAcceptedAt: new Date(),
    })
    .returning({ id: users.id });
  userId = u!.id;

  await db.insert(studentProfiles).values({
    userId,
    targetSitting: "oct_2026",
    targetModules: ["m1"],
    weeklyHoursAvailable: 10,
    geography: "india",
    currentYear: "year_12",
    onboardingCompletedAt: new Date(),
  });
});

afterAll(async () => {
  if (SKIP) return;
  await db.execute(sql`DELETE FROM curriculum_task WHERE user_id = ${userId}`);
  await db.delete(studentProfiles).where(eq(studentProfiles.userId, userId));
  await db.delete(users).where(eq(users.id, userId));
});

describe("replanForUser — trainer_complete reason", () => {
  itOrSkip("accepts the new reason and returns a well-formed summary", async () => {
    const summary = await replanForUser(userId, "trainer_complete");
    // Shape is consistent with other reasons; numeric counts are non-negative.
    expect(typeof summary.inserted).toBe("number");
    expect(typeof summary.skipped).toBe("number");
    expect(typeof summary.reweighted).toBe("number");
    expect(typeof summary.skipped_stale).toBe("number");
    expect(summary.inserted).toBeGreaterThanOrEqual(0);
  });

  itOrSkip("idempotent: a second trainer_complete call doesn't double-insert", async () => {
    const before = await db.execute(sql`
      SELECT count(*)::int AS n FROM curriculum_task WHERE user_id = ${userId}
    `);
    const nBefore = Number(before.rows[0]?.n ?? 0);

    await replanForUser(userId, "trainer_complete");

    const after = await db.execute(sql`
      SELECT count(*)::int AS n FROM curriculum_task WHERE user_id = ${userId}
    `);
    const nAfter = Number(after.rows[0]?.n ?? 0);

    // Second call must not duplicate rows. Tasks are deduped via task_key
    // metadata — generateTasksForUser is itself idempotent.
    expect(nAfter).toBe(nBefore);
  });
});

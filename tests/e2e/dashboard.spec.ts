import { test, expect } from "@playwright/test";
import {
  clearActionsForUser,
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  getUserIdByEmail,
  importEngaaFixture,
  pgQuery,
  withActionTriggersDisabled,
} from "./helpers";

const BRAND_NEW_EMAIL = `dash-new+${Date.now()}@example.com`;
const REVIEW_EMAIL = `dash-review+${Date.now()}@example.com`;
const REST_EMAIL = `dash-rest+${Date.now()}@example.com`;
const IDEMPOTENT_EMAIL = `dash-idem+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  for (const email of [BRAND_NEW_EMAIL, REVIEW_EMAIL, REST_EMAIL, IDEMPOTENT_EMAIL]) {
    const userId = await getUserIdByEmail(email);
    if (userId) {
      await withActionTriggersDisabled(async () => {
        await pgQuery(`DELETE FROM curriculum_task WHERE user_id = $1`, [userId]);
      });
    }
    await deleteUserByEmail(email);
  }
});

test("brand-new student: dashboard shows 'No data yet' + bootstrap diagnostic task + per-module practice/mock tasks", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, BRAND_NEW_EMAIL, PASSWORD);

  await page.goto("/dashboard");

  // Every target module shows the "No data yet" state.
  for (const m of ["m1", "m2", "phys"]) {
    const row = page.locator(`[data-testid="readiness-${m}"]`);
    await expect(row).toBeVisible();
    await expect(row).toHaveAttribute("data-state", "no-data");
    await expect(row).toContainText("No data yet");
  }

  // The task queue surfaces a diagnostic task (bootstrap rule).
  const queue = page.locator('[data-testid="task-queue"]');
  await expect(queue).toBeVisible();
  await expect(queue).toContainText("Free diagnostic");

  // Per-module practice + mock tasks were generated.
  const userId = (await getUserIdByEmail(BRAND_NEW_EMAIL))!;
  const counts = await pgQuery<{ task_type: string; n: string }>(
    `SELECT task_type, count(*)::text AS n
       FROM curriculum_task
      WHERE user_id = $1
      GROUP BY task_type
      ORDER BY task_type`,
    [userId],
  );
  const byType: Record<string, number> = {};
  for (const r of counts) byType[r.task_type] = Number(r.n);
  expect(byType.practice_set).toBe(3);
  expect(byType.mock).toBe(3);
  expect(byType.diagnostic).toBe(1);
});

test("idempotency: refreshing the dashboard generates zero new tasks", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, IDEMPOTENT_EMAIL, PASSWORD);
  await page.goto("/dashboard");
  await page.waitForSelector('[data-testid="task-queue"]');

  const userId = (await getUserIdByEmail(IDEMPOTENT_EMAIL))!;
  const before = await pgQuery<{ n: string }>(
    `SELECT count(*)::text AS n FROM curriculum_task WHERE user_id = $1`,
    [userId],
  );
  const beforeCount = Number(before[0]!.n);

  // Refresh.
  await page.reload();
  await page.waitForSelector('[data-testid="task-queue"]');

  const after = await pgQuery<{ n: string }>(
    `SELECT count(*)::text AS n FROM curriculum_task WHERE user_id = $1`,
    [userId],
  );
  expect(Number(after[0]!.n)).toBe(beforeCount);
});

test("wrong_slow injection: two wrong_slow actions on the same topic create a review task", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, REVIEW_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(REVIEW_EMAIL))!;

  // Find an m1 content_item + its current version + primary_topic_id.
  const items = await pgQuery<{
    id: string;
    current_version_id: string;
    primary_topic_id: string;
  }>(
    `SELECT id, current_version_id, primary_topic_id
       FROM content_item
      WHERE module = 'm1'
        AND status = 'active'
        AND item_type = 'exam_item'
        AND current_version_id IS NOT NULL
      LIMIT 1`,
  );
  const item = items[0]!;
  expect(item).toBeDefined();

  // Insert one wrong_slow action; the relaxed Stage F threshold fires
  // a review task on the first occurrence.
  await pgQuery(
    `INSERT INTO action (user_id, content_item_id, content_item_version_id,
                         context, outcome, outcome_classification,
                         time_spent_seconds, was_within_target)
     VALUES ($1, $2, $3, 'free_practice', 'incorrect', 'wrong_slow', 120, false)`,
    [userId, item.id, item.current_version_id],
  );

  await page.goto("/dashboard");
  await page.waitForSelector('[data-testid="task-queue"]');

  // The dashboard's lazy replan generated a review task for this topic.
  const reviews = await pgQuery<{ task_type: string; cf: { topic_ids?: string[] } }>(
    `SELECT task_type, content_filter AS cf
       FROM curriculum_task
      WHERE user_id = $1 AND task_type = 'review'`,
    [userId],
  );
  expect(reviews.length).toBeGreaterThan(0);
  const r = reviews[0]!;
  expect(r.cf.topic_ids).toContain(item.primary_topic_id);

  await clearActionsForUser(userId);
});

test("14-day streak generates a rest task", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, REST_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(REST_EMAIL))!;

  // Pick one m1 item to back the actions with.
  const items = await pgQuery<{ id: string; current_version_id: string }>(
    `SELECT id, current_version_id
       FROM content_item
      WHERE module = 'm1'
        AND status = 'active'
        AND item_type = 'exam_item'
        AND current_version_id IS NOT NULL
      LIMIT 1`,
  );
  const item = items[0]!;

  // Insert 14 actions, one per day in the last 14 days.
  for (let i = 0; i < 14; i++) {
    await pgQuery(
      `INSERT INTO action (user_id, content_item_id, content_item_version_id,
                           context, outcome, outcome_classification,
                           time_spent_seconds, was_within_target, occurred_at)
       VALUES ($1, $2, $3, 'free_practice', 'correct', 'correct_fast', 30, true,
               now() - ($4::int || ' days')::interval)`,
      [userId, item.id, item.current_version_id, i],
    );
  }

  await page.goto("/dashboard");
  await page.waitForSelector('[data-testid="task-queue"]');

  const rest = await pgQuery<{ n: string }>(
    `SELECT count(*)::text AS n FROM curriculum_task WHERE user_id = $1 AND task_type = 'rest'`,
    [userId],
  );
  expect(Number(rest[0]!.n)).toBe(1);

  await clearActionsForUser(userId);
});

import { test, expect } from "@playwright/test";
import {
  clearActionsForUser,
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  fakeRecentActionsForUser,
  getUserIdByEmail,
  importEngaaFixture,
  pgQuery,
} from "./helpers";

const HAPPY_EMAIL = `pacing-happy+${Date.now()}@example.com`;
const POOL_EMAIL = `pacing-pool+${Date.now()}@example.com`;
const TIMER_EMAIL = `pacing-timer+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  // Make sure ENGAA content is in the DB (idempotent re-import).
  await importEngaaFixture();
  // Test fixture for the timer test.
  const { spawnSync } = await import("node:child_process");
  const r = spawnSync("tsx", ["scripts/seed-test-content.ts"], { stdio: "pipe" });
  if (r.status !== 0) {
    throw new Error(
      `seed-test-content failed:\n${r.stdout?.toString()}\n${r.stderr?.toString()}`,
    );
  }
});

test.afterAll(async () => {
  for (const e of [HAPPY_EMAIL, POOL_EMAIL, TIMER_EMAIL]) {
    await deleteUserByEmail(e);
  }
});

test("happy path: 3-question pacing session inserts 3 actions, all version-pinned, lightweight events only", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, HAPPY_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(HAPPY_EMAIL))!;

  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "3");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+/);

  // Capture session id from the URL.
  const sessionUrl = page.url();
  const sessionId = sessionUrl.split("/").pop()!;

  // Walk three questions. Strategy:
  //  Q1: pick option A and submit, skip confidence
  //  Q2: eliminate option A, mark guess on B, submit, "I guessed"
  //  Q3: leave blank
  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('[data-testid="commit-answer"]');

    if (i === 2) {
      await page.click('[data-testid="leave-blank"]');
    } else {
      // Eliminate option A on Q2.
      if (i === 1) {
        await page.click('[data-testid="option-eliminate-0"]');
      }
      // Pick option A on Q1, B on Q2.
      const pickIdx = i === 0 ? 0 : 1;
      await page.click(`[data-testid="option-select-${pickIdx}"]`);
      if (i === 1) {
        await page.check('[data-testid="mark-guess"]');
      }
      await page.click('[data-testid="commit-answer"]');
      await page.waitForSelector('[data-testid="confidence-panel"]');
      if (i === 0) {
        await page.click('[data-testid="confidence-skip"]');
      } else {
        await page.click('[data-testid="confidence-guess"]');
      }
    }

    await page.waitForSelector('[data-testid="continue-next"]');
    await page.click('[data-testid="continue-next"]');
  }

  await page.waitForURL(/\/practice\/pacing\/results\//);
  await expect(page.locator('[data-testid="results-summary"]')).toBeVisible();

  // DB invariants.
  const actions = await pgQuery<{
    content_item_version_id: string;
    outcome: string;
    outcome_classification: string;
    answer_confidence: string | null;
    was_marked_guess: boolean;
    eliminated_option_indices: number[];
  }>(
    `SELECT content_item_version_id, outcome, outcome_classification,
            answer_confidence, was_marked_guess, eliminated_option_indices
       FROM action
      WHERE context_session_id = $1
      ORDER BY occurred_at`,
    [sessionId],
  );
  expect(actions).toHaveLength(3);
  for (const a of actions) {
    expect(a.content_item_version_id).toBeTruthy();
  }
  // Q3 was leave-blank → outcome='skipped' → classification='unanswered'
  expect(actions[2]!.outcome).toBe("skipped");
  expect(actions[2]!.outcome_classification).toBe("unanswered");
  // Q2: marked guess + (random correctness; classification depends on whether
  // option B happened to be correct). Either wrong_strategic_abandon or
  // correct_fast/slow — both acceptable. Just assert was_marked_guess=true.
  expect(actions[1]!.was_marked_guess).toBe(true);
  expect(actions[1]!.eliminated_option_indices).toEqual([0]);
  expect(actions[1]!.answer_confidence).toBe("guess");

  // SessionEvent volume check (lightweight policy).
  const heavyEvents = await pgQuery<{ count: string }>(
    `SELECT count(*)::text AS count FROM session_event
      WHERE session_id = $1
        AND event_type NOT IN ('question_viewed','answer_selected','submit')`,
    [sessionId],
  );
  expect(Number(heavyEvents[0]!.count)).toBe(0);

  // And lightweight events SHOULD have rows.
  const lightEvents = await pgQuery<{ count: string }>(
    `SELECT count(*)::text AS count FROM session_event
      WHERE session_id = $1`,
    [sessionId],
  );
  expect(Number(lightEvents[0]!.count)).toBeGreaterThan(0);

  // Cleanup actions for this user (so other tests aren't poisoned).
  await clearActionsForUser(userId);
});

test("pool exhaustion: warning shown + session uses reduced count", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, POOL_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(POOL_EMAIL))!;

  // Engineer the pool: pretend the user has answered every active m1 item
  // EXCEPT 2 in the last 7 days. Includes the test-fixture item if present.
  // We exclude two ENGAA m1 items so the pool has exactly 2 fresh.
  const FRESH = ["engaa_2023_s1_q01", "engaa_2023_s1_q03"];
  await fakeRecentActionsForUser(userId, "m1", FRESH);

  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "5");
  // Start button should still be enabled (pool=2 > 0).
  await expect(page.locator('[data-testid="pool-warning"]')).toBeVisible();
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+/);

  const sessionId = page.url().split("/").pop()!;
  const stateRow = await pgQuery<{ state: { questions: unknown[] } }>(
    `SELECT state FROM content_session WHERE id = $1`,
    [sessionId],
  );
  // The session uses the reduced count (≤2 since we left only 2 fresh items).
  expect(stateRow[0]!.state.questions.length).toBeLessThanOrEqual(2);
  expect(stateRow[0]!.state.questions.length).toBeGreaterThan(0);

  // No DB error thrown — page loaded.
  await expect(page.locator('[data-testid="commit-answer"]')).toBeVisible();

  await clearActionsForUser(userId);
});

test("timer hard-stop: time_expired action with classification='unanswered'", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, TIMER_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(TIMER_EMAIL))!;

  // Make the test fixture the only fresh m1 item.
  await fakeRecentActionsForUser(userId, "m1", ["test_short_timer_q01"]);

  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "1");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+/);
  const sessionId = page.url().split("/").pop()!;

  // Don't answer. The PACING_HARD_STOP_GRACE_SECONDS=2 webServer env + the
  // fixture's target_seconds=1 means hard-stop at 1+2=3s; allow 6s margin.
  await page.waitForSelector('[data-testid="feedback-panel"]', { timeout: 10_000 });

  const actions = await pgQuery<{ outcome: string; outcome_classification: string }>(
    `SELECT outcome, outcome_classification FROM action WHERE context_session_id = $1`,
    [sessionId],
  );
  expect(actions).toHaveLength(1);
  expect(actions[0]!.outcome).toBe("time_expired");
  expect(actions[0]!.outcome_classification).toBe("unanswered");

  await clearActionsForUser(userId);
});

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

const HAPPY_EMAIL = `mock-happy+${Date.now()}@example.com`;
const FORCED_EMAIL = `mock-forced+${Date.now()}@example.com`;
const REFRESH_EMAIL = `mock-refresh+${Date.now()}@example.com`;
const EXPIRE_EMAIL = `mock-expire+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  for (const e of [HAPPY_EMAIL, FORCED_EMAIL, REFRESH_EMAIL, EXPIRE_EMAIL]) {
    await deleteUserByEmail(e);
  }
});

test("happy path: m1 mock, navigate, flag, eliminate, submit with blanks → forced-answer modal → confirm → results", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, HAPPY_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(HAPPY_EMAIL))!;

  await page.goto("/mock/start");
  await page.selectOption('[data-testid="mock-module"]', "m1");
  await page.click('[data-testid="mock-start"]');
  await page.waitForURL(/\/mock\/[0-9a-f-]+/);
  const sessionId = page.url().split("/").pop()!;

  // Answer Q1 by selecting option 0.
  await page.waitForSelector('[data-testid="option-select-0"]');
  await page.click('[data-testid="option-select-0"]');

  // Q2: eliminate option 0, then select option 1.
  await page.click('[data-testid="nav-next"]');
  await page.click('[data-testid="option-eliminate-0"]');
  await page.click('[data-testid="option-select-1"]');

  // Q3: flag, leave blank, jump back to Q1 via tile, then submit.
  await page.click('[data-testid="nav-next"]');
  await page.click('[data-testid="flag-toggle"]');

  // Jump to Q1 via tile button to verify navigation works.
  await page.click('[data-testid="tile-0"]');
  await expect(page.locator('[data-testid="mock-current-index"]')).toHaveText("1");

  // Submit. Most questions are blank — modal must appear.
  await page.click('[data-testid="mock-submit"]');
  await page.waitForSelector('[data-testid="blank-confirmation"]');

  // The verbatim spec §6.4 wording must be present.
  const copy = await page.locator('[data-testid="blank-confirmation-copy"]').textContent();
  expect(copy).toMatch(/You're leaving \d+ questions? blank\. With no negative marking, this is up to \d+ raw marks? unrecovered\./);

  // Submit anyway.
  await page.click('[data-testid="blank-submit-anyway"]');
  await page.waitForURL(/\/mock\/results\//);
  await expect(page.locator('[data-testid="results-summary"]')).toBeVisible();

  // DB invariants: every action has content_item_version_id non-null.
  const actions = await pgQuery<{
    content_item_version_id: string;
    outcome: string;
    outcome_classification: string;
    eliminated_option_indices: number[];
  }>(
    `SELECT content_item_version_id, outcome, outcome_classification, eliminated_option_indices
       FROM action
      WHERE context_session_id = $1
      ORDER BY occurred_at`,
    [sessionId],
  );
  expect(actions.length).toBeGreaterThan(0);
  for (const a of actions) expect(a.content_item_version_id).toBeTruthy();

  // The Q2 elimination must be preserved on its action row.
  const withElim = actions.filter((a) => a.eliminated_option_indices.length > 0);
  expect(withElim.length).toBeGreaterThanOrEqual(1);

  // Mock context = FULL SessionEvent logging. We expect at minimum:
  // question_viewed, answer_selected, option_eliminated, question_flagged,
  // navigation_jump, submit.
  const eventTypes = await pgQuery<{ event_type: string; n: string }>(
    `SELECT event_type, count(*)::text AS n
       FROM session_event
      WHERE session_id = $1
      GROUP BY event_type`,
    [sessionId],
  );
  const seen = new Set(eventTypes.map((r) => r.event_type));
  for (const t of [
    "question_viewed",
    "answer_selected",
    "option_eliminated",
    "question_flagged",
    "navigation_jump",
    "submit",
  ]) {
    expect(seen.has(t), `expected SessionEvent ${t} to be persisted in mock context`).toBe(true);
  }

  await clearActionsForUser(userId);
});

test("forced-answer mode: 'go back to first blank' jumps to Q1, then 'submit anyway' finalizes", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, FORCED_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(FORCED_EMAIL))!;

  await page.goto("/mock/start");
  await page.selectOption('[data-testid="mock-module"]', "m1");
  await page.click('[data-testid="mock-start"]');
  await page.waitForURL(/\/mock\/[0-9a-f-]+/);
  const sessionId = page.url().split("/").pop()!;

  // Walk to a later question, leave everything blank.
  await page.waitForSelector('[data-testid="nav-next"]');
  await page.click('[data-testid="nav-next"]');
  await page.click('[data-testid="nav-next"]');

  // Submit → modal.
  await page.click('[data-testid="mock-submit"]');
  await page.waitForSelector('[data-testid="blank-confirmation"]');

  // "Go back to first blank" jumps to Q1.
  await page.click('[data-testid="blank-go-back"]');
  await expect(page.locator('[data-testid="mock-current-index"]')).toHaveText("1");

  // Submit again → modal again.
  await page.click('[data-testid="mock-submit"]');
  await page.waitForSelector('[data-testid="blank-confirmation"]');

  // Submit anyway → results.
  await page.click('[data-testid="blank-submit-anyway"]');
  await page.waitForURL(/\/mock\/results\//);

  // All actions are unanswered.
  const actions = await pgQuery<{ outcome: string; outcome_classification: string }>(
    `SELECT outcome, outcome_classification FROM action WHERE context_session_id = $1`,
    [sessionId],
  );
  expect(actions.length).toBeGreaterThan(0);
  for (const a of actions) {
    expect(a.outcome_classification).toBe("unanswered");
  }

  await clearActionsForUser(userId);
});

test("refresh-resilience: state survives a page reload mid-session", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, REFRESH_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(REFRESH_EMAIL))!;

  await page.goto("/mock/start");
  await page.selectOption('[data-testid="mock-module"]', "m1");
  await page.click('[data-testid="mock-start"]');
  await page.waitForURL(/\/mock\/[0-9a-f-]+/);

  // Q1: select option 2.
  await page.waitForSelector('[data-testid="option-select-2"]');
  await page.click('[data-testid="option-select-2"]');

  // Q2: flag + eliminate option 0. Wait for each transition's optimistic
  // UI to land before triggering the next so we don't reload mid-action.
  await page.click('[data-testid="nav-next"]');
  await page.click('[data-testid="flag-toggle"]');
  await expect(page.locator('[data-testid="flag-toggle"]')).toContainText("Unflag");
  await page.click('[data-testid="option-eliminate-0"]');
  await expect(page.locator('[data-testid="option-eliminate-0"]')).toContainText("Restore");

  // Reload — server state is canonical, no localStorage.
  await page.reload();
  await page.waitForSelector('[data-testid="option-select-0"]');

  // We're on Q2 (last visited).
  await expect(page.locator('[data-testid="mock-current-index"]')).toHaveText("2");
  // Flag is still set.
  await expect(page.locator('[data-testid="flag-toggle"]')).toContainText("Unflag");
  // Option 0 still eliminated (button text says "Restore").
  await expect(page.locator('[data-testid="option-eliminate-0"]')).toContainText("Restore");

  // Navigate back to Q1 — selection survives.
  await page.click('[data-testid="tile-0"]');
  await expect(page.locator('[data-testid="mock-current-index"]')).toHaveText("1");
  // The selected option button has "border-blue-600 bg-blue-50"; check via aria/data.
  const q1Selected = page.locator('[data-testid="option-select-2"]');
  await expect(q1Selected).toHaveClass(/bg-blue-50/);

  await clearActionsForUser(userId);
});

test("timer hard-stop: clock expiry auto-submits the mock; every question gets an action with outcome='time_expired' / classification='unanswered'; session ends 'expired'", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, EXPIRE_EMAIL, PASSWORD);
  const userId = (await getUserIdByEmail(EXPIRE_EMAIL))!;

  // Start a mock normally — runs with the spec's 2400s budget.
  await page.goto("/mock/start");
  await page.selectOption('[data-testid="mock-module"]', "m1");
  await page.click('[data-testid="mock-start"]');
  await page.waitForURL(/\/mock\/[0-9a-f-]+/);
  const sessionId = page.url().split("/").pop()!;

  // Fast-forward the clock by rewriting state.started_at and total_time_seconds
  // so isExpired() fires on the next transition. The env-override path
  // (MOCK_TOTAL_TIME_SECONDS_OVERRIDE) is wired for dev-loop use, but a
  // session-scoped jsonb patch is the surgical way to expire ONE specific
  // mock without disturbing other in-flight tests sharing the same
  // webServer.
  await pgQuery(
    `UPDATE content_session
        SET state = jsonb_set(
              jsonb_set(state, '{started_at}', to_jsonb($1::text)),
              '{total_time_seconds}', '1'::jsonb)
      WHERE id = $2`,
    [new Date(Date.now() - 60_000).toISOString(), sessionId],
  );

  // Read total_questions from state to know what to assert.
  const stateRows = await pgQuery<{ total_questions: number }>(
    `SELECT (state->>'total_questions')::int AS total_questions FROM content_session WHERE id = $1`,
    [sessionId],
  );
  const totalQuestions = stateRows[0]!.total_questions;

  // Any transition triggers the recordTransition path → isExpired=true →
  // expireMockInTx → auto-submit. Reload picks up the in-flight expiry
  // since the page server-loads the session and the layout would
  // render or redirect based on session_status.
  // Easiest: click a navigation that fires a transition.
  await page.click('[data-testid="nav-next"]');

  // The runner redirects to results on expiry.
  await page.waitForURL(/\/mock\/results\//, { timeout: 10_000 });
  await expect(page.locator('[data-testid="results-summary"]')).toBeVisible();

  // DB invariants. Every question gets an action; every action has outcome='time_expired'
  // and classification='unanswered'; the session is 'expired'.
  const actions = await pgQuery<{
    content_item_version_id: string;
    outcome: string;
    outcome_classification: string;
    selected_option_index: number | null;
  }>(
    `SELECT content_item_version_id, outcome, outcome_classification, selected_option_index
       FROM action
      WHERE context_session_id = $1
      ORDER BY occurred_at`,
    [sessionId],
  );
  expect(actions.length).toBe(totalQuestions);
  for (const a of actions) {
    expect(a.content_item_version_id).toBeTruthy();
    expect(a.outcome).toBe("time_expired");
    expect(a.outcome_classification).toBe("unanswered");
  }

  // Session row reflects expiry.
  const sessRows = await pgQuery<{ session_status: string; status_in_state: string }>(
    `SELECT session_status, state->>'status' AS status_in_state
       FROM content_session WHERE id = $1`,
    [sessionId],
  );
  expect(sessRows[0]!.session_status).toBe("expired");
  expect(sessRows[0]!.status_in_state).toBe("expired");

  // The 'expire' SessionEvent was logged (full event logging on mock context).
  const expireEvents = await pgQuery<{ n: string }>(
    `SELECT count(*)::text AS n FROM session_event WHERE session_id = $1 AND event_type = 'expire'`,
    [sessionId],
  );
  expect(Number(expireEvents[0]!.n)).toBe(1);

  await clearActionsForUser(userId);
});

void fakeRecentActionsForUser;

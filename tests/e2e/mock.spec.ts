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
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  for (const e of [HAPPY_EMAIL, FORCED_EMAIL, REFRESH_EMAIL]) {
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

void fakeRecentActionsForUser;

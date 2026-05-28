import { test, expect } from "@playwright/test";
import {
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  importEngaaFixture,
} from "./helpers";

const EMAIL_FRESH = `history-fresh+${Date.now()}@example.com`;
const EMAIL_WITH_SESSIONS = `history-sess+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  for (const e of [EMAIL_FRESH, EMAIL_WITH_SESSIONS]) await deleteUserByEmail(e);
});

test("history: empty state for a brand-new student", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, EMAIL_FRESH, PASSWORD);
  await page.goto("/history");
  await expect(page.locator('[data-testid="history-empty"]')).toBeVisible();
  await expect(page.locator('[data-testid="history-list"]')).toHaveCount(0);
});

test("history: two completed sessions render as rows linking to /sessions/<id>", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, EMAIL_WITH_SESSIONS, PASSWORD);

  // Run two short trainer sessions.
  for (let s = 0; s < 2; s++) {
    await page.goto("/practice/pacing/start");
    await page.selectOption('[data-testid="trainer-module"]', "m1");
    await page.fill('[data-testid="trainer-count"]', "1");
    await page.click('[data-testid="trainer-start"]');
    await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
    await page.waitForSelector('[data-testid="commit-answer"]');
    await page.click('[data-testid="option-select-0"]');
    await page.click('[data-testid="commit-answer"]');
    await page.waitForSelector('[data-testid="confidence-panel"]');
    await page.click('[data-testid="confidence-skip"]');
    await page.click('[data-testid="continue-next"]');
    await page.waitForURL(/\/practice\/pacing\/results\//);
  }

  await page.goto("/history");
  await expect(page.locator('[data-testid="history-empty"]')).toHaveCount(0);
  const rows = page.locator('[data-testid^="history-row-"]');
  await expect(rows).toHaveCount(2);

  // Click the first row → land on its Session Review.
  await rows.first().click();
  await page.waitForURL(/\/sessions\/[0-9a-f-]+$/);
  await expect(
    page.locator('[data-testid="session-review-heading"]'),
  ).toBeVisible();
});

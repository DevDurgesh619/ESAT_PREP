import { test, expect } from "@playwright/test";
import {
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  getUserIdByEmail,
  importEngaaFixture,
} from "./helpers";

const STUDENT = `review+${Date.now()}@example.com`;
const STRANGER = `review-stranger+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  for (const e of [STUDENT, STRANGER]) await deleteUserByEmail(e);
});

test("session review: trainer session shows question cards with answer + correct + classification, filterable", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, STUDENT, PASSWORD);

  // Run a 3-question trainer session.
  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "3");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
  const sessionUrl = page.url();
  const sessionId = sessionUrl.split("/").pop()!;

  for (let i = 0; i < 3; i++) {
    await page.waitForSelector('[data-testid="commit-answer"]');
    await page.click('[data-testid="option-select-0"]');
    await page.click('[data-testid="commit-answer"]');
    await page.waitForSelector('[data-testid="confidence-panel"]');
    await page.click('[data-testid="confidence-skip"]');
    await page.waitForSelector('[data-testid="continue-next"]');
    await page.click('[data-testid="continue-next"]');
  }
  await page.waitForURL(/\/practice\/pacing\/results\//);

  // Visit the unified Session Review page.
  await page.goto(`/sessions/${sessionId}`);
  await expect(
    page.locator('[data-testid="session-review-heading"]'),
  ).toContainText("Practice");
  // Three question cards rendered.
  for (let i = 1; i <= 3; i++) {
    await expect(
      page.locator(`[data-testid="session-review-q-${i}"]`),
    ).toBeVisible();
  }

  // Filter chip: click "Correct (fast)" — only matching cards remain.
  await page.click('[data-testid="session-review-filter-correct_fast"]');
  await page.waitForURL(/classification=correct_fast/);
  const filteredCards = page.locator('[data-testid^="session-review-q-"]');
  const filteredCount = await filteredCards.count();
  // Could be 0 (none of the 3 happened to be correct_fast) or up to 3; just
  // assert it's ≤ 3 and that data-classification matches when present.
  expect(filteredCount).toBeLessThanOrEqual(3);
  if (filteredCount > 0) {
    const cls = await filteredCards.first().getAttribute("data-classification");
    expect(cls).toBe("correct_fast");
  }
});

test("session review: stranger's session returns 404", async ({ page, browser }) => {
  // Sign up the stranger and run a session.
  await ensureActiveOnboardedStudent(page, STRANGER, PASSWORD);
  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "1");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
  const strangerSessionId = page.url().split("/").pop()!;
  await page.waitForSelector('[data-testid="commit-answer"]');
  await page.click('[data-testid="option-select-0"]');
  await page.click('[data-testid="commit-answer"]');
  await page.waitForSelector('[data-testid="confidence-panel"]');
  await page.click('[data-testid="confidence-skip"]');
  await page.click('[data-testid="continue-next"]');
  await page.waitForURL(/\/practice\/pacing\/results\//);

  // Open a new context for the OTHER student.
  const ctx = await browser.newContext();
  const studentPage = await ctx.newPage();
  // Sign in as the first student via the standard signin flow.
  await studentPage.goto("/signin");
  await studentPage.fill('input[name="email"]', STUDENT);
  await studentPage.fill('input[name="password"]', PASSWORD);
  await studentPage.click('button[type="submit"]');
  await studentPage.waitForURL(/\/dashboard|\/onboarding/);

  // Attempt to view the stranger's session.
  const resp = await studentPage.goto(`/sessions/${strangerSessionId}`);
  expect(resp?.status()).toBe(404);
  await ctx.close();
});

// Stage G.1 — verifies the layered LLM cross-session insight is absent
// when the feature flag is off (default), so we don't accidentally ship a
// dependency on the API call. Live-API coverage is gated on a manual env
// var (RUN_LLM_INTEGRATION=true) and not part of the regular suite.
import { test, expect } from "@playwright/test";
import {
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  importEngaaFixture,
} from "./helpers";

const STUDENT = `xinsight+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  await deleteUserByEmail(STUDENT);
});

test("cross-session insight is absent when ENABLE_LLM_INSIGHTS is unset", async ({ page }) => {
  // This test relies on the webServer being started WITHOUT the env flag
  // (the default). Playwright's playwright.config.ts spawns next dev with
  // a fixed env; ENABLE_LLM_INSIGHTS is not part of that fixture.
  await ensureActiveOnboardedStudent(page, STUDENT, PASSWORD);

  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "1");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+/);

  // Answer + commit.
  await page.waitForSelector('[data-testid="commit-answer"]');
  await page.click('[data-testid="option-select-0"]');
  await page.click('[data-testid="commit-answer"]');
  await page.waitForSelector('[data-testid="confidence-panel"]');
  await page.click('[data-testid="confidence-skip"]');
  await page.click('[data-testid="continue-next"]');

  await page.waitForURL(/\/practice\/pacing\/results\//);
  // Templated insight still ships.
  await expect(page.locator('[data-testid="results-insight"]')).toBeVisible();
  // Cross-session insight must NOT render when the flag is off.
  await expect(page.locator('[data-testid="cross-session-insight"]')).toHaveCount(0);
});

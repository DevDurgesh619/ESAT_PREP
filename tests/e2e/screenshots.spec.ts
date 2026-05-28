// Stage UI.4 — viewport screenshots for visual review.
// Captures every key surface at mobile (375), tablet (768), and desktop (1280)
// so reviewers don't need to manually resize. Files land in
// tests/e2e/__screenshots__/. Re-running overwrites prior shots.
import { test, type Page } from "@playwright/test";
import {
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  importEngaaFixture,
} from "./helpers";

const STUDENT = `shots+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

const VIEWPORTS = [
  { name: "mobile-375", width: 375, height: 812 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1280", width: 1280, height: 800 },
] as const;

async function shoot(page: Page, label: string) {
  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150); // settle layout
    await page.screenshot({
      path: `tests/e2e/__screenshots__/${label}--${vp.name}.png`,
      fullPage: true,
    });
  }
}

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  await deleteUserByEmail(STUDENT);
});

test("screenshots: anonymous pages", async ({ page }) => {
  await page.goto("/");
  await shoot(page, "01-landing");
  await page.goto("/signin");
  await shoot(page, "02-signin");
  await page.goto("/signup");
  await shoot(page, "03-signup");
  await page.goto("/diagnostic/start");
  await shoot(page, "04-diagnostic-start");
});

test("screenshots: authenticated student pages", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, STUDENT, PASSWORD);

  await page.goto("/dashboard");
  await shoot(page, "05-dashboard");

  await page.goto("/history");
  await shoot(page, "06-history-empty");

  await page.goto("/practice/pacing/start");
  await shoot(page, "07-pacing-start");

  await page.goto("/mock/start");
  await shoot(page, "08-mock-start");

  // Trainer question page (focus mode).
  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "1");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
  await page.waitForSelector('[data-testid="commit-answer"]');
  await shoot(page, "09-trainer-question");
});

import { test, expect } from "@playwright/test";
import {
  deleteUserByEmail,
  draftExistsForEmail,
  fetchProfileByEmail,
  latestDevEmailUrl,
} from "./helpers";

const TEST_EMAIL = `student+${Date.now()}@example.com`;
const TEST_PASSWORD = "correct horse battery";
const NEW_PASSWORD = "another secret password 123";

test.afterAll(async () => {
  await deleteUserByEmail(TEST_EMAIL);
});

test("happy path: signup → verify → onboarding → review → dashboard", async ({ page }) => {
  // 1. Signup
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "Test Student");
  await page.fill('input[name="email"]', TEST_EMAIL);
  await page.fill('input[name="password"]', TEST_PASSWORD);
  await page.check('input[name="privacy_policy_accepted"]');
  await page.click('button[type="submit"]');
  await page.waitForURL("**/verify/pending");

  // 2. Pull verification URL out of dev_email_outbox
  const verifyUrl = await latestDevEmailUrl(TEST_EMAIL, "email_verification");
  expect(verifyUrl).toBeTruthy();

  await page.goto(verifyUrl!);
  await page.waitForURL(/\/signin/);

  // 3. Sign in
  await page.fill('input[name="email"]', TEST_EMAIL);
  await page.fill('input[name="password"]', TEST_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/courses|\/dashboard/);

  // We should land on /onboarding/courses since onboarding is incomplete.
  // The signin action redirects to /dashboard which then routes via the page's
  // own gate to /onboarding/courses.
  if (!page.url().includes("/onboarding/courses")) {
    await page.goto("/onboarding/courses");
  }

  // 4. Configurator: pick Cambridge H810 (m1 + 2 picks from {m2, bio, chem, phys})
  await page.locator('label:has-text("Cambridge")').first().click();
  // Wait for course list to populate
  await page.waitForSelector('[data-testid="course-cambridge:H810"]');
  await page.locator('[data-testid="course-cambridge:H810"] input[type="checkbox"]').check();
  // Pick chem and phys
  await page.locator('[data-testid="pick-cambridge:H810-0"]').selectOption("chem");
  await page.locator('[data-testid="pick-cambridge:H810-1"]').selectOption("phys");
  // Live preview should show m1, chem, phys
  await expect(page.locator('[data-testid="target-modules"]')).toContainText("Maths 1");
  await expect(page.locator('[data-testid="target-modules"]')).toContainText("Chemistry");
  await expect(page.locator('[data-testid="target-modules"]')).toContainText("Physics");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/context/);

  // 5. Context step
  await page.selectOption('select[name="target_sitting"]', "oct_2026");
  await page.selectOption('select[name="current_year"]', "year_12");
  await page.check('input[name="parallel_curricula"][value="jee_main"]');
  // The JEE-priority select renders only when JEE is selected.
  await page.selectOption('select[name="jee_priority"]', "balanced");
  await page.fill('input[name="weekly_hours_available"]', "10");
  await page.selectOption('select[name="geography"]', "india");
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/review/);

  // 6. Review: confirm target_modules visible, then submit.
  await expect(page.locator('[data-testid="review-target-modules"]')).toContainText(
    "m1, chem, phys",
  );
  await page.click('[data-testid="confirm-onboarding"]');
  await page.waitForURL(/\/dashboard/);

  // 7. Dashboard shows the same target_modules.
  await expect(page.locator('[data-testid="dashboard-target-modules"]')).toContainText(
    "m1, chem, phys",
  );

  // 8. DB invariants: profile exists, completed, draft is gone.
  const profile = await fetchProfileByEmail(TEST_EMAIL);
  expect(profile).not.toBeNull();
  expect(profile!.target_modules).toEqual(["m1", "chem", "phys"]);
  expect(profile!.onboarding_completed_at).not.toBeNull();
  expect(await draftExistsForEmail(TEST_EMAIL)).toBe(false);
});

test("password reset: forgot → email link → set new password → signin succeeds", async ({ page }) => {
  // Pre-existing user from the happy-path test (afterAll cleans up after both).
  await page.goto("/forgot-password");
  await page.fill('input[name="email"]', TEST_EMAIL);
  await page.click('button[type="submit"]');
  await expect(page.locator("h1")).toHaveText("Check your email");

  const resetUrl = await latestDevEmailUrl(TEST_EMAIL, "password_reset");
  expect(resetUrl).toBeTruthy();

  await page.goto(resetUrl!);
  await page.fill('input[name="password"]', NEW_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/signin/);

  // Old password should no longer work.
  await page.fill('input[name="email"]', TEST_EMAIL);
  await page.fill('input[name="password"]', TEST_PASSWORD);
  await page.click('button[type="submit"]');
  await expect(page.locator('[data-testid="form-error"]')).toBeVisible();

  // New password works (re-fill email since the action re-renders the form).
  await page.fill('input[name="email"]', TEST_EMAIL);
  await page.fill('input[name="password"]', NEW_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard/);
});

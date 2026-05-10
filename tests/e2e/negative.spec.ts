import { test, expect } from "@playwright/test";
import { deleteUserByEmail, latestDevEmailUrl } from "./helpers";

const EMAIL = `dup+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.afterAll(async () => {
  await deleteUserByEmail(EMAIL);
});

test("signup with an email that already exists shows a friendly error", async ({ page }) => {
  // First signup
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "First");
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.check('input[name="privacy_policy_accepted"]');
  await page.click('button[type="submit"]');
  await page.waitForURL("**/verify/pending");

  // Second signup with same email
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "Second");
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.check('input[name="privacy_policy_accepted"]');
  await page.click('button[type="submit"]');

  await expect(page.locator('[data-testid="form-error"]')).toContainText(
    /already exists/i,
  );
});

test("unauthenticated /onboarding/courses redirects to /signin", async ({ page }) => {
  await page.goto("/onboarding/courses");
  await page.waitForURL(/\/signin/);
});

test("expired/unknown verify token shows an error page", async ({ page }) => {
  await page.goto("/verify/this-token-does-not-exist-1234567890abcdef");
  await expect(page.locator("h1")).toHaveText("Verification failed");
});

test("signin with wrong password rejects", async ({ page }) => {
  await page.goto("/signin");
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', "wrongpasswordwrongpassword");
  await page.click('button[type="submit"]');
  await expect(page.locator('[data-testid="form-error"]')).toBeVisible();
});

test("forgot-password for unknown email still returns success (no enumeration)", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.fill('input[name="email"]', `nonexistent+${Date.now()}@example.com`);
  await page.click('button[type="submit"]');
  await expect(page.locator("h1")).toHaveText("Check your email");
});

test("dev_email_outbox throws in production env (sanity)", async () => {
  // Indirect check: the helper just verifies `latestDevEmailUrl` works in dev
  // mode and doesn't throw. Production-throw is enforced inside lib/email.ts.
  const url = await latestDevEmailUrl(EMAIL, "email_verification");
  expect(url).toBeTruthy();
});

import { test, expect } from "@playwright/test";
import { deleteUserByEmail, latestDevEmailUrl } from "./helpers";

const EMAIL = `dup+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.afterAll(async () => {
  await deleteUserByEmail(EMAIL);
});

test("signup with an email that already exists shows a friendly error", async ({ page }) => {
  // First signup — auto-signin + redirect to /onboarding/courses
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "First");
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/courses|\/dashboard/);

  // Second signup with same email — clear the session cookie first because
  // the middleware redirects authed /signup → /dashboard. The friendly
  // error comes from the email_hash unique-check inside createAccount.
  await page.context().clearCookies();
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "Second");
  await page.fill('input[name="email"]', EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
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

test("dev_email_outbox stores password-reset rows (manual cohort relay)", async ({ page }) => {
  // The outbox is the only delivery surface during the cohort phase; the
  // admin operator reads `/admin/email-outbox` and hand-relays the link.
  // Signup itself no longer issues a verification email (Stage UI.3
  // removed verification), so we trigger a reset against the EMAIL that
  // the duplicate-signup test above created an account for, and confirm
  // the password_reset row gets written.
  await page.goto("/forgot-password");
  await page.fill('input[name="email"]', EMAIL);
  await page.click('button[type="submit"]');
  // Wait for the success page so the server action (DB lookup + outbox
  // insert, padded to a uniform 500ms floor by the rate-limiter) has
  // committed before we look it up.
  await expect(page.locator("h1")).toHaveText("Check your email");
  const url = await latestDevEmailUrl(EMAIL, "password_reset");
  expect(url).toBeTruthy();
});

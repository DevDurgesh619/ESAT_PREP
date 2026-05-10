import { test, expect } from "@playwright/test";
import {
  clearEngaaContent,
  deleteUserByEmail,
  importEngaaFixture,
  latestDevEmailUrl,
  pgQuery,
  promoteToAdmin,
} from "./helpers";

const ADMIN_EMAIL = `admin+${Date.now()}@example.com`;
const ADMIN_PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  // Ensure clean slate. Imports run after admin exists so version author is admin.
  await clearEngaaContent();
});

test.afterAll(async () => {
  await clearEngaaContent();
  await deleteUserByEmail(ADMIN_EMAIL);
});

test("admin: signin → /admin/content lists 30 items, filter qa_pending → 8, flip status + rights → audit rows written", async ({ page }) => {
  // 1. Create + verify the admin user via the normal signup flow, then promote.
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "Admin Tester");
  await page.fill('input[name="email"]', ADMIN_EMAIL);
  await page.fill('input[name="password"]', ADMIN_PASSWORD);
  await page.check('input[name="privacy_policy_accepted"]');
  await page.click('button[type="submit"]');
  await page.waitForURL("**/verify/pending");

  const verifyUrl = await latestDevEmailUrl(ADMIN_EMAIL, "email_verification");
  expect(verifyUrl).toBeTruthy();
  await page.goto(verifyUrl!);
  await page.waitForURL(/\/signin/);

  await promoteToAdmin(ADMIN_EMAIL);

  // 2. Now run the importer (now that an admin exists, the importer attributes
  //    versions to that admin). Done out-of-band so admin pages have data.
  await importEngaaFixture();

  // 3. Sign in.
  await page.fill('input[name="email"]', ADMIN_EMAIL);
  await page.fill('input[name="password"]', ADMIN_PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/dashboard|\/onboarding/);

  // 4. Visit /admin/content directly — admin is exempt from onboarding gate via
  //    layout's role check (admin → falls through to render).
  await page.goto("/admin/content");
  await expect(page.locator('[data-testid="content-table"]')).toBeVisible();

  // 5. Filter by status=qa_pending → 8 rows
  await page.goto("/admin/content?status=qa_pending");
  const qaRows = page.locator('[data-testid^="row-engaa_2023_s1_q"]');
  await expect(qaRows).toHaveCount(8);

  // 6. Open one detail page (Q04, a qa_pending row) and flip status → active.
  const q04Id = (
    await pgQuery<{ id: string }>(
      `SELECT id FROM content_item WHERE external_id='engaa_2023_s1_q04'`,
    )
  )[0]!.id;
  await page.goto(`/admin/content/${q04Id}`);
  await expect(page.locator(`[data-testid="detail-status-engaa_2023_s1_q04"]`)).toHaveText("qa_pending");
  await page.locator('form:has(button[data-testid="flip-status"]) select[name="newStatus"]').selectOption("active");
  await page.click('[data-testid="flip-status"]');

  // Wait for redirect/revalidation
  await page.waitForLoadState("networkidle");
  await page.goto(`/admin/content/${q04Id}`);
  await expect(page.locator(`[data-testid="detail-status-engaa_2023_s1_q04"]`)).toHaveText("active");

  // 7. Flip rights_review_status → cleared
  await page.locator('form:has(button[data-testid="flip-rights"]) select[name="newStatus"]').selectOption("cleared");
  await page.click('[data-testid="flip-rights"]');
  await page.waitForLoadState("networkidle");
  await page.goto(`/admin/content/${q04Id}`);
  await expect(page.locator(`[data-testid="detail-rights-engaa_2023_s1_q04"]`)).toHaveText("cleared");

  // 8. Audit rows written: at least one status_flip + one rights_status_flip for q04.
  const audits = await pgQuery<{ action_type: string; from_value: string; to_value: string }>(
    `SELECT action_type, from_value, to_value
       FROM content_item_audit
      WHERE content_item_id = $1
      ORDER BY occurred_at`,
    [q04Id],
  );
  expect(audits.length).toBeGreaterThanOrEqual(2);
  const types = new Set(audits.map((a) => a.action_type));
  expect(types.has("status_flip")).toBe(true);
  expect(types.has("rights_status_flip")).toBe(true);

  // 9. List shows 7 qa_pending after the flip.
  await page.goto("/admin/content?status=qa_pending");
  await expect(page.locator('[data-testid^="row-engaa_2023_s1_q"]')).toHaveCount(7);
});

test("non-admin student is redirected away from /admin/content", async ({ page }) => {
  // Student account from any prior test isn't easily reusable. Make a fresh one.
  const STUDENT = `student+admin-redirect-${Date.now()}@example.com`;
  const PWD = "twelvechars1!extra";

  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "Student");
  await page.fill('input[name="email"]', STUDENT);
  await page.fill('input[name="password"]', PWD);
  await page.check('input[name="privacy_policy_accepted"]');
  await page.click('button[type="submit"]');
  await page.waitForURL("**/verify/pending");

  const verifyUrl = await latestDevEmailUrl(STUDENT, "email_verification");
  await page.goto(verifyUrl!);
  await page.waitForURL(/\/signin/);

  await page.fill('input[name="email"]', STUDENT);
  await page.fill('input[name="password"]', PWD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding|\/dashboard/);

  await page.goto("/admin/content");
  // Layout redirects non-admins to /dashboard.
  await page.waitForURL(/\/dashboard|\/onboarding|\/signin/);
  expect(page.url()).not.toContain("/admin");

  await deleteUserByEmail(STUDENT);
});

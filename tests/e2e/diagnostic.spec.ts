import { test, expect } from "@playwright/test";
import {
  deleteUserByEmail,
  importEngaaFixture,
  pgQuery,
  withActionTriggersDisabled,
} from "./helpers";
import { hashEmail } from "../../src/lib/email-hash";

const DIAG_EMAIL = `diag-anon+${Date.now()}@example.com`;
const LINK_EMAIL = `diag-link+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  // Order matters: clean diagnostic_submission BEFORE the user, because the
  // cascade from "user" → content_session is restricted by
  // diagnostic_submission's FK to content_session.
  await withActionTriggersDisabled(async () => {
    for (const email of [DIAG_EMAIL, LINK_EMAIL]) {
      const eh = hashEmail(email);
      const sessions = await pgQuery<{ id: string }>(
        `SELECT diagnostic_session_id AS id FROM diagnostic_submission WHERE email_hash = $1`,
        [eh],
      );
      await pgQuery(`DELETE FROM diagnostic_submission WHERE email_hash = $1`, [eh]);
      for (const s of sessions) {
        await pgQuery(`DELETE FROM action WHERE context_session_id = $1`, [s.id]);
        await pgQuery(`DELETE FROM session_event WHERE session_id = $1`, [s.id]);
        await pgQuery(`DELETE FROM content_session WHERE id = $1`, [s.id]);
      }
    }
  });
  // The diagnostic flow doesn't create users for the anon email — but the
  // link test signs up after, which does create one.
  await deleteUserByEmail(LINK_EMAIL);
});

test("anonymous diagnostic: begin → answer all → results page → email capture → DiagnosticSubmission row written", async ({ page }) => {
  await page.goto("/diagnostic/start");
  // Pick m2 + phys alongside the always-required m1, so the diagnostic
  // covers exactly the modules an m1/m2/phys student would face.
  await page.check('[data-testid="module-pick-m2"] input[name="modules"]');
  await page.check('[data-testid="module-pick-phys"] input[name="modules"]');
  await page.click('[data-testid="diagnostic-begin"]');
  await page.waitForURL(/\/diagnostic\/[0-9a-f-]+/);
  const sessionId = page.url().split("/").pop()!;

  // Walk through every question. Pick option 0 if available, skip if not.
  // The diagnostic seeds 12 questions; we don't know which option is correct.
  for (let i = 0; i < 20; i++) {
    if (page.url().includes("/diagnostic/results/")) break;
    await page.waitForSelector('[data-testid="diag-skip"]:not([disabled])', { timeout: 10_000 });
    const beforeIndex = await page
      .locator('[data-testid="diagnostic-current-index"]')
      .textContent();
    // Just skip every question — simpler and avoids selection/race issues.
    // The test only needs to reach the results page.
    await page.click('[data-testid="diag-skip"]');
    // Wait until either the index advances or we land on results.
    await Promise.race([
      page.waitForURL(/\/diagnostic\/results\//, { timeout: 10_000 }).catch(() => {}),
      page
        .waitForFunction(
          (b) =>
            document.querySelector('[data-testid="diagnostic-current-index"]')
              ?.textContent !== b,
          beforeIndex,
          { timeout: 10_000 },
        )
        .catch(() => {}),
    ]);
  }

  await page.waitForURL(/\/diagnostic\/results\//);
  // Every per-module readiness line must follow the explicit-evidence form.
  const moduleLine = page.locator('[data-testid^="diag-module-"]').first();
  await expect(moduleLine).toBeVisible();
  await expect(moduleLine).toContainText(/Based on \d+ questions?, your \w+ readiness range is [\d.]+–[\d.]+ \(/);
  // The student picked m1/m2/phys — bio must not appear in the results.
  await expect(page.locator('[data-testid="diag-module-bio"]')).toHaveCount(0);

  // Email capture.
  await page.fill('[data-testid="diag-email"]', DIAG_EMAIL);
  await page.check('[data-testid="diag-privacy"]');
  await page.click('[data-testid="diag-submit"]');

  // Should redirect to /signup with diagnostic_email pre-fill.
  await page.waitForURL(/\/signup\?diagnostic_email=/);

  // DiagnosticSubmission row exists and points at the session.
  const eh = hashEmail(DIAG_EMAIL);
  const subs = await pgQuery<{
    id: string;
    diagnostic_session_id: string;
    user_id: string | null;
    data_retention_delete_after: string;
    marketing_consent: boolean;
  }>(
    `SELECT id, diagnostic_session_id, user_id, data_retention_delete_after, marketing_consent
       FROM diagnostic_submission
      WHERE email_hash = $1`,
    [eh],
  );
  expect(subs).toHaveLength(1);
  expect(subs[0]!.diagnostic_session_id).toBe(sessionId);
  expect(subs[0]!.user_id).toBeNull();
  // Retention is ~18 months out.
  const retentionMs = new Date(subs[0]!.data_retention_delete_after).getTime() - Date.now();
  const eighteenMonthsMs = 18 * 30 * 24 * 60 * 60 * 1000;
  expect(retentionMs).toBeGreaterThan(eighteenMonthsMs * 0.9);
});

test("diagnostic → user link: signing up with the same email re-points DiagnosticSubmission.user_id", async ({ page }) => {
  // Start + complete a diagnostic.
  await page.goto("/diagnostic/start");
  await page.check('[data-testid="module-pick-m2"] input[name="modules"]');
  await page.check('[data-testid="module-pick-phys"] input[name="modules"]');
  await page.click('[data-testid="diagnostic-begin"]');
  await page.waitForURL(/\/diagnostic\/[0-9a-f-]+/);
  const sessionId = page.url().split("/").pop()!;

  for (let i = 0; i < 20; i++) {
    if (page.url().includes("/diagnostic/results/")) break;
    await page.waitForSelector('[data-testid="diag-skip"]:not([disabled])', { timeout: 10_000 });
    const beforeIndex = await page
      .locator('[data-testid="diagnostic-current-index"]')
      .textContent();
    await page.click('[data-testid="diag-skip"]');
    await Promise.race([
      page.waitForURL(/\/diagnostic\/results\//, { timeout: 10_000 }).catch(() => {}),
      page
        .waitForFunction(
          (b) =>
            document.querySelector('[data-testid="diagnostic-current-index"]')
              ?.textContent !== b,
          beforeIndex,
          { timeout: 10_000 },
        )
        .catch(() => {}),
    ]);
  }
  await page.waitForURL(/\/diagnostic\/results\//);

  await page.fill('[data-testid="diag-email"]', LINK_EMAIL);
  await page.check('[data-testid="diag-privacy"]');
  await page.click('[data-testid="diag-submit"]');
  await page.waitForURL(/\/signup\?diagnostic_email=/);

  const eh = hashEmail(LINK_EMAIL);
  const before = await pgQuery<{ user_id: string | null }>(
    `SELECT user_id FROM diagnostic_submission WHERE email_hash = $1`,
    [eh],
  );
  expect(before[0]!.user_id).toBeNull();

  // Now sign up with the same email. Stage UI.3 — auto-signin + redirect
  // to /onboarding/courses (privacy checkbox + email verification removed).
  await page.goto("/signup");
  await page.fill('input[name="display_name"]', "Linked User");
  await page.fill('input[name="email"]', LINK_EMAIL);
  await page.fill('input[name="password"]', PASSWORD);
  await page.click('button[type="submit"]');
  await page.waitForURL(/\/onboarding\/courses|\/dashboard/);

  // The signup action's linkDiagnosticToUser should have re-pointed the rows.
  const after = await pgQuery<{ user_id: string | null }>(
    `SELECT user_id FROM diagnostic_submission WHERE email_hash = $1`,
    [eh],
  );
  expect(after[0]!.user_id).not.toBeNull();

  // The associated content_session.user_id should also be re-pointed off the sentinel.
  const sess = await pgQuery<{ user_id: string }>(
    `SELECT user_id FROM content_session WHERE id = $1`,
    [sessionId],
  );
  expect(sess[0]!.user_id).not.toBe("00000000-0000-0000-0000-000000000000");
});

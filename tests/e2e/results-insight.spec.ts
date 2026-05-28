import { test, expect } from "@playwright/test";
import {
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  importEngaaFixture,
  pgQuery,
  withActionTriggersDisabled,
} from "./helpers";

const EMAIL = `insight+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  await deleteUserByEmail(EMAIL);
});

test("results page renders a templated insight + suggestion link", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, EMAIL, PASSWORD);

  // Run a 3-question trainer session.
  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "3");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
  const sessionId = page.url().split("/").pop()!;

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

  // ResultsInsight panel appears with a headline and (optionally) a suggestion.
  const insight = page.locator('[data-testid="results-insight"]');
  await expect(insight).toBeVisible();
  const headline = await page
    .locator('[data-testid="results-insight-headline"]')
    .textContent();
  expect(headline?.length ?? 0).toBeGreaterThan(0);

  // The detailed breakdown is now collapsed inside a <details>.
  const detailsSummary = page.locator("summary", {
    hasText: "Detailed breakdown",
  });
  await expect(detailsSummary).toBeVisible();

  // The "See every question" link points at /sessions/<id>.
  await expect(
    page.locator('[data-testid="results-session-review-link"]'),
  ).toHaveAttribute("href", `/sessions/${sessionId}`);
});

test("results insight forces a fast_failing headline by injecting wrong+fast actions", async ({ page }) => {
  const EMAIL2 = `insight-ff+${Date.now()}@example.com`;
  await ensureActiveOnboardedStudent(page, EMAIL2, PASSWORD);

  try {
    // Start and finish a 3-question trainer session (any content).
    await page.goto("/practice/pacing/start");
    await page.selectOption('[data-testid="trainer-module"]', "m1");
    await page.fill('[data-testid="trainer-count"]', "3");
    await page.click('[data-testid="trainer-start"]');
    await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
    const sessionId = page.url().split("/").pop()!;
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

    // Force the action rows for this session into a fast_failing pattern:
    // - time_spent_seconds drastically below target_seconds
    // - 60% wrong_fast
    // The action table is append-only; drop the triggers for this dev-only update.
    await withActionTriggersDisabled(async () => {
      await pgQuery(
      `WITH src AS (
         SELECT a.id, civ.target_seconds,
                row_number() OVER (ORDER BY a.occurred_at) AS rn
           FROM action a
           JOIN content_item_version civ ON civ.id = a.content_item_version_id
          WHERE a.context_session_id = $1
       )
       UPDATE action SET
         time_spent_seconds = (SELECT GREATEST(1, (src.target_seconds * 0.3)::int) FROM src WHERE src.id = action.id),
         was_within_target  = false,
         outcome            = (CASE WHEN (SELECT rn FROM src WHERE src.id = action.id) <= 2 THEN 'incorrect' ELSE 'correct' END)::outcome,
         outcome_classification = (CASE WHEN (SELECT rn FROM src WHERE src.id = action.id) <= 2 THEN 'wrong_fast' ELSE 'correct_fast' END)::outcome_classification
       WHERE id IN (SELECT id FROM src)`,
        [sessionId],
      );
    });

    // Reload the results page; insight should be fast_failing now.
    await page.goto(`/practice/pacing/results/${sessionId}`);
    await expect(page.locator('[data-testid="results-insight"]')).toHaveAttribute(
      "data-headline-key",
      /fast_failing|fast_inaccurate/,
    );
    // Suggestion button present and points at a pacing-start URL.
    await expect(
      page.locator('[data-testid="results-insight-suggestion"]'),
    ).toHaveAttribute("href", /\/practice\/pacing\/start\?module=/);
  } finally {
    await deleteUserByEmail(EMAIL2);
  }
});

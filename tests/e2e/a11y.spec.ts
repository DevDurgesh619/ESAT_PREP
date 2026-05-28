// Stage UI.4 — automated a11y audit across the surfaces we ship.
// Asserts zero "serious" or "critical" violations per page (WCAG AA baseline).
// "moderate" / "minor" findings are surfaced in the report but do not block.
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  importEngaaFixture,
} from "./helpers";

const STUDENT = `a11y+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

const SERIOUS_OR_CRITICAL: Array<"serious" | "critical"> = ["serious", "critical"];

async function scan(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const blockers = results.violations.filter((v) =>
    SERIOUS_OR_CRITICAL.includes(v.impact as "serious" | "critical"),
  );
  if (blockers.length > 0) {
    const summary = blockers
      .map(
        (v) =>
          `  - [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} node${v.nodes.length === 1 ? "" : "s"})`,
      )
      .join("\n");
    // eslint-disable-next-line no-console
    console.error(`\nA11y violations on ${label}:\n${summary}`);
  }
  expect(blockers, `serious/critical a11y violations on ${label}`).toEqual([]);
}

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  await deleteUserByEmail(STUDENT);
});

// ── Anonymous surfaces ──────────────────────────────────────────────────────
test("a11y: landing /", async ({ page }) => {
  await page.goto("/");
  await scan(page, "landing /");
});

test("a11y: /signin", async ({ page }) => {
  await page.goto("/signin");
  await scan(page, "/signin");
});

test("a11y: /signup", async ({ page }) => {
  await page.goto("/signup");
  await scan(page, "/signup");
});

test("a11y: /diagnostic/start", async ({ page }) => {
  await page.goto("/diagnostic/start");
  await scan(page, "/diagnostic/start");
});

// ── Authenticated surfaces — uses one student for all ───────────────────────
test.describe("a11y: authenticated student surfaces", () => {
  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await ensureActiveOnboardedStudent(page, STUDENT, PASSWORD);
    await ctx.close();
  });

  test("a11y: /dashboard (with diagnostic-recommendation tasks)", async ({ page }) => {
    await page.goto("/signin");
    await page.fill('input[name="email"]', STUDENT);
    await page.fill('input[name="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/dashboard/);
    await scan(page, "/dashboard");
  });

  test("a11y: /history empty state", async ({ page }) => {
    await page.goto("/signin");
    await page.fill('input[name="email"]', STUDENT);
    await page.fill('input[name="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/dashboard/);
    await page.goto("/history");
    await scan(page, "/history (empty)");
  });

  test("a11y: /practice/pacing/start", async ({ page }) => {
    await page.goto("/signin");
    await page.fill('input[name="email"]', STUDENT);
    await page.fill('input[name="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/dashboard/);
    await page.goto("/practice/pacing/start");
    await scan(page, "/practice/pacing/start");
  });

  test("a11y: /mock/start", async ({ page }) => {
    await page.goto("/signin");
    await page.fill('input[name="email"]', STUDENT);
    await page.fill('input[name="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/dashboard/);
    await page.goto("/mock/start");
    await scan(page, "/mock/start");
  });

  test("a11y: pacing question page (focus mode)", async ({ page }) => {
    await page.goto("/signin");
    await page.fill('input[name="email"]', STUDENT);
    await page.fill('input[name="password"]', PASSWORD);
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/dashboard/);
    await page.goto("/practice/pacing/start");
    await page.selectOption('[data-testid="trainer-module"]', "m1");
    await page.fill('[data-testid="trainer-count"]', "1");
    await page.click('[data-testid="trainer-start"]');
    await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
    await page.waitForSelector('[data-testid="commit-answer"]');
    await scan(page, "trainer question");
  });
});

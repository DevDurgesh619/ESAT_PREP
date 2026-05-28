// Stage UI.4 — keyboard navigation + dialog focus-trap verification.
// Highest-risk surfaces (focus-mode trainer + forced-answer modal §6.4).
import { test, expect } from "@playwright/test";
import {
  deleteUserByEmail,
  ensureActiveOnboardedStudent,
  importEngaaFixture,
} from "./helpers";

const STUDENT = `keys+${Date.now()}@example.com`;
const PASSWORD = "twelvechars1!extra";

test.beforeAll(async () => {
  await importEngaaFixture();
});

test.afterAll(async () => {
  await deleteUserByEmail(STUDENT);
});

test("keyboard: signin form is fully tab-navigable", async ({ page }) => {
  await page.goto("/signin");
  // Anchor focus to the page so the first Tab doesn't get intercepted by
  // browser chrome. Then walk the tab order: email → password → submit.
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());

  // Walk up to 20 Tabs to find the email input.
  let found = false;
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press("Tab");
    const name = await page.evaluate(() =>
      (document.activeElement as HTMLElement | null)?.getAttribute("name") ?? "",
    );
    if (name === "email") {
      found = true;
      break;
    }
  }
  expect(found, "email input must be reachable via Tab").toBe(true);

  // From email, the next focusable should be password.
  await page.keyboard.press("Tab");
  const passwordFocused = await page.evaluate(() =>
    (document.activeElement as HTMLElement | null)?.getAttribute("name"),
  );
  expect(passwordFocused).toBe("password");

  // Then the submit button.
  await page.keyboard.press("Tab");
  const isSubmit = await page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return a?.tagName === "BUTTON" && (a as HTMLButtonElement).type === "submit";
  });
  expect(isSubmit).toBe(true);
});

test("keyboard: trainer commit-answer reachable via Tab", async ({ page }) => {
  await ensureActiveOnboardedStudent(page, STUDENT, PASSWORD);

  await page.goto("/practice/pacing/start");
  await page.selectOption('[data-testid="trainer-module"]', "m1");
  await page.fill('[data-testid="trainer-count"]', "1");
  await page.click('[data-testid="trainer-start"]');
  await page.waitForURL(/\/practice\/pacing\/[0-9a-f-]+$/);
  await page.waitForSelector('[data-testid="commit-answer"]');

  // Select an option so commit-answer becomes enabled (disabled buttons are
  // skipped in the tab order, depending on the browser).
  await page.click('[data-testid="option-select-0"]');

  // Anchor focus to the body so the first Tab doesn't get intercepted.
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());

  // commit-answer must be reachable in a bounded number of Tabs.
  let found = false;
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const active = await page.evaluate(() =>
      document.activeElement?.getAttribute("data-testid"),
    );
    if (active === "commit-answer") {
      found = true;
      break;
    }
  }
  expect(found, "commit-answer must be reachable via Tab").toBe(true);
});

test("keyboard: ForcedAnswerDialog traps focus + closes on Escape", async ({ page }) => {
  // Run a 1-question mock, leave blank, submit → forced-answer dialog.
  // Use a separate user to avoid race with the trainer test above.
  const email = `keys-mock+${Date.now()}@example.com`;
  await ensureActiveOnboardedStudent(page, email, PASSWORD);
  try {
    await page.goto("/mock/start");
    await page.selectOption('[data-testid="mock-module"]', "m1");
    await page.click('[data-testid="mock-start"]');
    await page.waitForURL(/\/mock\/[0-9a-f-]+/);

    // Do NOT answer — submit → dialog should appear.
    await page.click('[data-testid="mock-submit"]');
    await page.waitForSelector('[data-testid="blank-confirmation"]');

    // Dialog is open. Tab should keep focus inside the dialog.
    const insideDialog = async () =>
      page.evaluate(() => {
        const dlg = document.querySelector('[data-testid="blank-confirmation"]');
        return dlg ? dlg.contains(document.activeElement) : false;
      });

    // Tab 6 times — focus should never escape the dialog while it's open.
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      expect(
        await insideDialog(),
        `focus escaped the dialog on Tab #${i + 1}`,
      ).toBe(true);
    }

    // Escape closes the dialog (Radix Dialog default).
    await page.keyboard.press("Escape");
    await expect(
      page.locator('[data-testid="blank-confirmation"]'),
    ).toBeHidden();
  } finally {
    await deleteUserByEmail(email);
  }
});

import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  // Single worker so dev_email_outbox lookups stay deterministic.
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      // Shorter grace window so the timer test doesn't wait the spec's 30s
      // grace period. NODE_ENV !== 'production' so the override is honored;
      // production never reaches this path.
      PACING_HARD_STOP_GRACE_SECONDS: "2",
      // Allow Playwright fixtures (`external_id LIKE 'test_%'`) through the
      // question selectors. Real students never see them.
      E2E_ALLOW_TEST_FIXTURES: "1",
    },
  },
});

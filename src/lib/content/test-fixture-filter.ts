// Excludes Playwright test fixtures (`external_id` starting with `test_`)
// from student-facing question selectors. Real students must never see
// `test_short_timer_q01` (body: "TEST: pick option B"), which exists only
// to drive the timer-hardstop e2e test.
//
// The Playwright timer test still needs the fixture in its eligible pool.
// Bypass via `E2E_ALLOW_TEST_FIXTURES=1` in the dev-server env — Playwright
// sets it in `playwright.config.ts > webServer.env`.
//
// Two fragments are exported because some selectors alias the table (`ci`)
// and the diagnostic selector uses an unaliased `content_item` query.
import { sql } from "drizzle-orm";

const allow = process.env.E2E_ALLOW_TEST_FIXTURES === "1";

export const EXCLUDE_TEST_FIXTURES_CI = allow
  ? sql``
  : sql`AND ci.external_id NOT LIKE 'test\_%' ESCAPE '\'`;

export const EXCLUDE_TEST_FIXTURES_BARE = allow
  ? sql``
  : sql`AND external_id NOT LIKE 'test\_%' ESCAPE '\'`;

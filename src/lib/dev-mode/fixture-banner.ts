// Stage F.5 — gate util for the dev-mode banner that appears on the
// dashboard and the result pages when the active content pool is mostly
// dev_fixture_* placeholder items. Suppresses automatically once real
// content is dominant. Wrapped in React.cache() so multiple banner mounts
// on the same page share one query.
import { cache } from "react";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export const FIXTURE_BANNER_THRESHOLD = 0.5;

export const shouldShowDevFixtureBanner = cache(
  async (): Promise<boolean> => {
    if (process.env.NODE_ENV === "production") return false;

    const rows = await db.execute(sql`
      SELECT
        count(*) FILTER (WHERE external_id LIKE 'dev_fixture_%') AS dev,
        count(*) AS total
      FROM content_item
      WHERE status = 'active' AND item_type = 'exam_item'
    `);
    const r = rows.rows[0] ?? { dev: 0, total: 0 };
    const dev = Number(r.dev ?? 0);
    const total = Number(r.total ?? 0);
    if (total === 0) return false;
    return dev / total > FIXTURE_BANNER_THRESHOLD;
  },
);

/**
 * Pure helper for unit-testing the threshold without hitting the DB.
 * Mirrors `shouldShowDevFixtureBanner`'s logic minus the cache + query.
 */
export function computeShouldShowBanner(
  dev: number,
  total: number,
  nodeEnv: string | undefined,
): boolean {
  if (nodeEnv === "production") return false;
  if (total === 0) return false;
  return dev / total > FIXTURE_BANNER_THRESHOLD;
}

// Resolve the canonical target_seconds for a question, and the hard-stop grace
// period for non-mock contexts (spec §6.2). The version is canonical at read
// time (Stage A decision); the item-level default_target_seconds is the seed
// value for new versions only.
import type { ContentItemVersion } from "@/db/schema/content";

export const DEFAULT_HARD_STOP_GRACE_SECONDS = 30;

/**
 * Get the per-question target time (seconds) from the version row.
 * Wrapper exists so callers don't reach into the schema and so future
 * post-versioning policies (per-user adjustments, calibration) have one
 * choke point.
 */
export function resolveTargetSeconds(version: Pick<ContentItemVersion, "targetSeconds">): number {
  return version.targetSeconds;
}

/**
 * Hard-stop grace period for non-mock contexts. Spec §6.2 sets it to 30s.
 * The Playwright timer test needs a much shorter grace; an env var allows
 * the test webServer to override. Production cannot reach the override path
 * because NODE_ENV='production' falls through to the default.
 */
export function getHardStopGraceSeconds(): number {
  if (process.env.NODE_ENV === "production") return DEFAULT_HARD_STOP_GRACE_SECONDS;
  const raw = process.env.PACING_HARD_STOP_GRACE_SECONDS;
  if (!raw) return DEFAULT_HARD_STOP_GRACE_SECONDS;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return DEFAULT_HARD_STOP_GRACE_SECONDS;
  return Math.floor(n);
}

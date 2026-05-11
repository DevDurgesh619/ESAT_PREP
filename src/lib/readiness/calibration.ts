// Raw score (weighted ratio in [0, 1]) → 1.0–9.0 ESAT scale center.
//
// Spec §9.1 step 2: "Map raw score to an estimated 1.0–9.0 scale using a
// calibration curve seeded from public ESAT data (median raw → 4.5; 90th
// percentile raw → 7.0)."
//
// We don't have access to the underlying Pearson VUE item parameters or a
// public ESAT dataset to fit a Rasch curve. Until pilot data arrives, we
// linearly interpolate through the two spec-given anchor points:
//
//   raw = 0.50 → center = 4.5   (median)
//   raw = 0.85 → center = 7.0   (90th percentile)
//
// Slope = (7.0 - 4.5) / (0.85 - 0.50) = 2.5 / 0.35 ≈ 7.14.
//
// User-revised at Stage F plan approval: linear, not bucketed. Buckets
// create a UI artifact where students within a bucket see identical
// ranges regardless of progress and crossing a boundary causes a jump.
//
// Tune the anchor points post-pilot; the function shape can change with
// no caller refactor — the spec contract is "raw in, ESAT-scale out."
export const CALIBRATION_ANCHORS = {
  medianRaw: 0.5,
  medianCenter: 4.5,
  ninetiethRaw: 0.85,
  ninetiethCenter: 7.0,
} as const;

const SLOPE =
  (CALIBRATION_ANCHORS.ninetiethCenter - CALIBRATION_ANCHORS.medianCenter) /
  (CALIBRATION_ANCHORS.ninetiethRaw - CALIBRATION_ANCHORS.medianRaw);

export function rawToCenter(raw: number): number {
  const c =
    CALIBRATION_ANCHORS.medianCenter +
    (raw - CALIBRATION_ANCHORS.medianRaw) * SLOPE;
  return Math.max(1.0, Math.min(9.0, c));
}

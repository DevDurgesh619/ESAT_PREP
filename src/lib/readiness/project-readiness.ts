// Stage G.1 — "ready in N weeks" projection.
//
// Buckets a user's recent actions into N overlapping rolling-30-day windows,
// each ending one week later than the previous, computes a centerScore per
// bucket via the same pure readiness function used for the current estimate,
// then fits a simple linear trend over those points.
//
// Returns null whenever the signal is too thin or noisy to honestly project:
//   - any window has sampleSize < `minSamplePerWeek`
//   - R² of the linear fit < `minRSquared`
//   - regression denominator collapses (zero variance in x)
//
// This is INDICATIVE, NOT PREDICTIVE. Four weekly data points cannot support
// real statistical inference. The R² + sample-size gates exist to suppress
// dishonest numbers, not to make the projection rigorous. Re-evaluate after
// real user data accumulates.
import type { Module } from "@/db/enums";
import {
  computeReadinessForModule,
  type ReadinessInput,
} from "./compute-readiness";

export type ReadinessProjection = {
  status: "at_target" | "on_track" | "off_track";
  weekTarget: number;
  readyInWeeks: number | null; // populated only when status === "on_track"
};

export type ProjectReadinessInput = ReadinessInput & {
  occurredAt: Date;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function projectReadiness(args: {
  module: Module;
  actions: ProjectReadinessInput[];
  now?: Date;
  target?: number;
  windowDays?: number;
  weeks?: number;
  minSamplePerWeek?: number;
  minRSquared?: number;
  maxProjectionWeeks?: number;
}): ReadinessProjection | null {
  const target = args.target ?? 7.0;
  const now = args.now ?? new Date();
  const windowDays = args.windowDays ?? 30;
  const weeks = args.weeks ?? 4;
  const minSample = args.minSamplePerWeek ?? 20;
  const minR2 = args.minRSquared ?? 0.5;
  const maxWeeks = args.maxProjectionWeeks ?? 12;

  // Build weeks snapshots: index 0 = oldest, weeks-1 = most recent.
  // Each snapshot is a rolling-`windowDays` window ending at
  //   (now - (weeks-1-i) * 7 days).
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < weeks; i++) {
    const weeksBack = weeks - 1 - i;
    const end = new Date(now.getTime() - weeksBack * 7 * ONE_DAY_MS);
    const start = new Date(end.getTime() - windowDays * ONE_DAY_MS);
    const inWindow = args.actions.filter(
      (a) => a.occurredAt > start && a.occurredAt <= end,
    );
    if (inWindow.length < minSample) return null;
    const r = computeReadinessForModule(args.module, inWindow);
    if (r.centerScore === null) return null;
    points.push({ x: i, y: r.centerScore });
  }

  const current = points[points.length - 1]!.y;
  if (current >= target) {
    return { status: "at_target", weekTarget: target, readyInWeeks: null };
  }

  // Linear regression on (x: week index, y: centerScore).
  const n = points.length;
  const sumX = points.reduce((s, p) => s + p.x, 0);
  const sumY = points.reduce((s, p) => s + p.y, 0);
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (const p of points) {
    num += (p.x - meanX) * (p.y - meanY);
    denX += (p.x - meanX) ** 2;
    denY += (p.y - meanY) ** 2;
  }
  if (denX === 0) return null;
  const slope = num / denX;
  // R² for a simple linear regression equals the squared correlation.
  // When denY == 0 (flat y), correlation is undefined; treat as "no trend".
  const r2 = denY === 0 ? 0 : (num * num) / (denX * denY);
  if (r2 < minR2) return null;
  if (slope <= 0) {
    return { status: "off_track", weekTarget: target, readyInWeeks: null };
  }
  const weeksAhead = Math.ceil((target - current) / slope);
  if (weeksAhead > maxWeeks || weeksAhead <= 0) {
    return { status: "off_track", weekTarget: target, readyInWeeks: null };
  }
  return { status: "on_track", weekTarget: target, readyInWeeks: weeksAhead };
}

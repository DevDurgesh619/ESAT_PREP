// JEE-aware priority weight modulation per spec §10.4.
//
// Gate (all three required):
//   - parallel_curricula includes 'jee_main' (or 'jee_advanced')
//   - jee_priority === 'balanced'
//   - weekly_hours_available <= 5
//
// When the gate is open:
//   - tasks with jee_overlap='full'    →  weight *= 0.7  (deprioritized)
//   - tasks with jee_overlap='none'    →  weight *= 1.3  (prioritized)
//   - tasks with jee_overlap='partial' →  unchanged
//   - tasks with jee_overlap='na'      →  unchanged
//
// Pure. Tested for every cell of the truth table.

export type JeePriority = "esat_first" | "jee_first" | "balanced" | "na";
export type JeeOverlap = "full" | "partial" | "none" | "na";

export type JeeModulationProfile = {
  parallelCurricula: string[];
  jeePriority: JeePriority;
  weeklyHoursAvailable: number;
};

export function gateOpen(p: JeeModulationProfile): boolean {
  const hasJee =
    p.parallelCurricula.includes("jee_main") ||
    p.parallelCurricula.includes("jee_advanced");
  return (
    hasJee && p.jeePriority === "balanced" && p.weeklyHoursAvailable <= 5
  );
}

export function applyJeeModulation(
  base: number,
  taskJeeOverlap: JeeOverlap,
  profile: JeeModulationProfile,
): number {
  if (!gateOpen(profile)) return clamp(base);
  if (taskJeeOverlap === "full") return clamp(base * 0.7);
  if (taskJeeOverlap === "none") return clamp(base * 1.3);
  return clamp(base);
}

function clamp(n: number): number {
  return Math.max(0.0, Math.min(1.0, n));
}

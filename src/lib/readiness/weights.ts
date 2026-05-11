// Shared difficulty weights for any surface that estimates readiness from
// Action outcomes. Promoted to v2.1 spec correction candidate (decisions
// log 2026-05-11): spec §9.1's flat correct/total ratio is amended to use
// these weights so a student who gets all hard items right ranks above
// one who got all easy items right.
//
// Consumers:
//   - src/lib/diagnostic/compute-result.ts  (Stage E)
//   - src/lib/readiness/compute-readiness.ts (Stage F)
export const DIFFICULTY_WEIGHTS = {
  easy: 1,
  medium: 2,
  hard: 3,
  unrated: 2,
} as const;

export type DifficultyBand = keyof typeof DIFFICULTY_WEIGHTS;

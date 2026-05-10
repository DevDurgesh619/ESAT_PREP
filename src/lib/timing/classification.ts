// Five-way outcome classification per spec §6.3. Pure function — no DB calls,
// no side effects. Computed at action-insert time and stored on the Action row
// (don't recompute on read).
import type {
  Outcome,
  OutcomeClassification,
  AnswerConfidence,
} from "@/db/enums";

export type ClassifyInput = {
  outcome: Outcome;
  selectedOptionIndex: number | null;
  correctOptionIndex: number;
  wasWithinTarget: boolean;
  wasMarkedGuess: boolean;
};

/**
 * Spec §6.3 algorithm. The spec uses "unanswered" as a shorthand for any
 * non-answered final outcome. Mapped to the Outcome enum literals:
 *   - 'skipped'             → user explicitly skipped
 *   - 'flagged_unanswered'  → user flagged but never committed
 *   - 'time_expired'        → timer ran out (regardless of partial selection)
 * All three classify as 'unanswered'.
 *
 * Otherwise:
 *   if selected == correct:
 *       'correct_fast' if within_target else 'correct_slow'
 *   else:
 *       if !within_target: 'wrong_slow'
 *       elif was_marked_guess: 'wrong_strategic_abandon'
 *       else: 'wrong_fast'
 *
 * Note: time_expired ALWAYS classifies as 'unanswered' regardless of whether
 * the user happened to land on the correct option — spec treats running out
 * of time as not-answered for analytic purposes.
 */
const UNANSWERED_OUTCOMES: ReadonlySet<Outcome> = new Set<Outcome>([
  "skipped",
  "flagged_unanswered",
  "time_expired",
]);

export function classifyOutcome(input: ClassifyInput): OutcomeClassification {
  if (UNANSWERED_OUTCOMES.has(input.outcome)) return "unanswered";
  const correct = input.selectedOptionIndex === input.correctOptionIndex;
  if (correct) return input.wasWithinTarget ? "correct_fast" : "correct_slow";
  if (!input.wasWithinTarget) return "wrong_slow";
  return input.wasMarkedGuess ? "wrong_strategic_abandon" : "wrong_fast";
}

// Re-export so action-insert and tests don't need a separate import.
export type { Outcome, OutcomeClassification, AnswerConfidence };

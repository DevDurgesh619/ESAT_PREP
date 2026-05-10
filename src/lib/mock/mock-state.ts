// Pure state-machine transitions for mock sessions. No I/O, no DB.
// The mock-session server module wraps these in a transaction and writes
// the result back to content_session.state.
import type { SessionStateDoc, SessionQuestion } from "@/db/schema/sessions";

export type MockTransition =
  | { type: "view"; questionIndex: number }
  | { type: "select"; questionIndex: number; optionIndex: number }
  | { type: "change"; questionIndex: number; optionIndex: number }
  | { type: "eliminate"; questionIndex: number; optionIndex: number; undo?: boolean }
  | { type: "flag"; questionIndex: number; flagged: boolean }
  | { type: "navigate"; toIndex: number; reason: "next" | "previous" | "jump" };

export class InvalidTransition extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTransition";
  }
}

function assertInProgress(state: SessionStateDoc): void {
  if (state.status !== "in_progress") {
    throw new InvalidTransition(
      `cannot transition a ${state.status} session`,
    );
  }
}

function assertIndex(state: SessionStateDoc, idx: number): void {
  if (idx < 0 || idx >= state.total_questions) {
    throw new InvalidTransition(
      `questionIndex ${idx} out of range (0..${state.total_questions - 1})`,
    );
  }
}

/**
 * Apply a single transition to a state document. Returns a new SessionStateDoc.
 * Mutates `last_activity_at` to nowIso on every transition.
 *
 * Pure: caller is responsible for atomic UPDATE + SessionEvent write.
 */
export function applyMockTransition(
  state: SessionStateDoc,
  transition: MockTransition,
  nowIso: string,
): SessionStateDoc {
  assertInProgress(state);
  // Defensive deep copy of questions[] — JSONB round-trip would otherwise
  // share references with the caller's prior state object.
  const questions: SessionQuestion[] = state.questions.map((q) => ({ ...q }));
  const flagged = new Set(state.flagged_question_indices);
  let currentIndex = state.current_question_index;

  switch (transition.type) {
    case "view": {
      assertIndex(state, transition.questionIndex);
      const q = questions[transition.questionIndex]!;
      q.visited_count += 1;
      currentIndex = transition.questionIndex;
      break;
    }
    case "select": {
      assertIndex(state, transition.questionIndex);
      const q = questions[transition.questionIndex]!;
      if (q.selected_option_index !== null) {
        throw new InvalidTransition(
          "use 'change' to overwrite an existing selection",
        );
      }
      q.selected_option_index = transition.optionIndex;
      break;
    }
    case "change": {
      assertIndex(state, transition.questionIndex);
      const q = questions[transition.questionIndex]!;
      if (q.selected_option_index === null) {
        throw new InvalidTransition(
          "use 'select' for the first selection on a blank question",
        );
      }
      q.selected_option_index = transition.optionIndex;
      break;
    }
    case "eliminate": {
      assertIndex(state, transition.questionIndex);
      const q = questions[transition.questionIndex]!;
      const setOf = new Set(q.eliminated_option_indices);
      if (transition.undo) {
        setOf.delete(transition.optionIndex);
      } else {
        setOf.add(transition.optionIndex);
      }
      q.eliminated_option_indices = Array.from(setOf).sort((a, b) => a - b);
      break;
    }
    case "flag": {
      assertIndex(state, transition.questionIndex);
      const q = questions[transition.questionIndex]!;
      q.flagged = transition.flagged;
      if (transition.flagged) flagged.add(transition.questionIndex);
      else flagged.delete(transition.questionIndex);
      break;
    }
    case "navigate": {
      assertIndex(state, transition.toIndex);
      const q = questions[transition.toIndex]!;
      q.visited_count += 1;
      currentIndex = transition.toIndex;
      break;
    }
  }

  return {
    ...state,
    questions,
    flagged_question_indices: Array.from(flagged).sort((a, b) => a - b),
    current_question_index: currentIndex,
    last_activity_at: nowIso,
  };
}

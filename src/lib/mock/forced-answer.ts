// Forced-answer mock mode (spec §6.4). Pure helpers; the server-action
// contract in mock-session.ts decides whether to gate submission.
import type { SessionStateDoc } from "@/db/schema/sessions";

export function countBlankQuestions(state: SessionStateDoc): number {
  return state.questions.filter((q) => q.selected_option_index === null).length;
}

export function firstBlankIndex(state: SessionStateDoc): number | null {
  for (let i = 0; i < state.questions.length; i++) {
    if (state.questions[i]!.selected_option_index === null) return i;
  }
  return null;
}

/**
 * Spec §6.4 verbatim copy with N pluralization. The exact spec sentence is:
 *   "You're leaving 3 questions blank. With no negative marking, this is up
 *    to 3 raw marks unrecovered."
 * For n=1 we render "1 question" / "1 raw mark".
 *
 * The blank-confirmation modal MUST display this string exactly. Tested
 * against the spec quote in forced-answer.test.ts.
 */
export function formatBlankConfirmationCopy(n: number): string {
  const qWord = n === 1 ? "question" : "questions";
  const mWord = n === 1 ? "mark" : "marks";
  return `You're leaving ${n} ${qWord} blank. With no negative marking, this is up to ${n} raw ${mWord} unrecovered.`;
}

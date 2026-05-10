import { describe, it, expect } from "vitest";
import {
  countBlankQuestions,
  firstBlankIndex,
  formatBlankConfirmationCopy,
} from "./forced-answer";
import type { SessionStateDoc, SessionQuestion } from "@/db/schema/sessions";

function q(selected: number | null, flagged = false): SessionQuestion {
  return {
    content_item_id: "ci",
    content_item_version_id: "civ",
    selected_option_index: selected,
    flagged,
    time_spent_seconds: 0,
    visited_count: 0,
    eliminated_option_indices: [],
    answer_confidence: null,
    was_marked_guess: false,
  };
}

function state(qs: SessionQuestion[]): SessionStateDoc {
  return {
    module: "m1",
    content_set_id: "cs",
    total_questions: qs.length,
    total_time_seconds: 2400,
    questions: qs,
    current_question_index: 0,
    flagged_question_indices: [],
    time_remaining_seconds: 2400,
    status: "in_progress",
    started_at: "2026-05-10T12:00:00Z",
    last_activity_at: "2026-05-10T12:00:00Z",
    submitted_at: null,
  };
}

describe("countBlankQuestions", () => {
  it("counts only questions with null selection", () => {
    expect(countBlankQuestions(state([q(null), q(0), q(null), q(2)]))).toBe(2);
  });

  it("returns 0 when all are answered", () => {
    expect(countBlankQuestions(state([q(0), q(1), q(2)]))).toBe(0);
  });

  it("returns total when all are blank", () => {
    expect(countBlankQuestions(state([q(null), q(null)]))).toBe(2);
  });
});

describe("firstBlankIndex", () => {
  it("returns null when all answered", () => {
    expect(firstBlankIndex(state([q(0), q(1)]))).toBeNull();
  });

  it("finds the first blank, even after answered ones", () => {
    expect(firstBlankIndex(state([q(0), q(1), q(null), q(null)]))).toBe(2);
  });
});

describe("formatBlankConfirmationCopy", () => {
  // Spec §6.4 — verbatim. The example uses N=3.
  it("matches the spec's exact 3-blank wording", () => {
    expect(formatBlankConfirmationCopy(3)).toBe(
      "You're leaving 3 questions blank. With no negative marking, this is up to 3 raw marks unrecovered.",
    );
  });

  it("singularizes for n=1", () => {
    expect(formatBlankConfirmationCopy(1)).toBe(
      "You're leaving 1 question blank. With no negative marking, this is up to 1 raw mark unrecovered.",
    );
  });

  it("pluralizes for n=27 (full mock)", () => {
    expect(formatBlankConfirmationCopy(27)).toBe(
      "You're leaving 27 questions blank. With no negative marking, this is up to 27 raw marks unrecovered.",
    );
  });
});

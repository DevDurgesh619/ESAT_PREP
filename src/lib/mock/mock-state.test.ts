import { describe, it, expect } from "vitest";
import { applyMockTransition, InvalidTransition } from "./mock-state";
import type { SessionStateDoc, SessionQuestion } from "@/db/schema/sessions";

const NOW = "2026-05-10T12:05:00Z";

function q(): SessionQuestion {
  return {
    content_item_id: "ci",
    content_item_version_id: "civ",
    selected_option_index: null,
    flagged: false,
    time_spent_seconds: 0,
    visited_count: 0,
    eliminated_option_indices: [],
    answer_confidence: null,
    was_marked_guess: false,
  };
}

function freshState(n = 3): SessionStateDoc {
  return {
    module: "m1",
    content_set_id: "cs",
    total_questions: n,
    total_time_seconds: 2400,
    questions: Array.from({ length: n }, () => q()),
    current_question_index: 0,
    flagged_question_indices: [],
    time_remaining_seconds: 2400,
    status: "in_progress",
    started_at: "2026-05-10T12:00:00Z",
    last_activity_at: "2026-05-10T12:00:00Z",
    submitted_at: null,
  };
}

describe("applyMockTransition", () => {
  it("view increments visited_count and updates current_question_index", () => {
    const s1 = applyMockTransition(freshState(), { type: "view", questionIndex: 1 }, NOW);
    expect(s1.current_question_index).toBe(1);
    expect(s1.questions[1]!.visited_count).toBe(1);
    expect(s1.last_activity_at).toBe(NOW);
  });

  it("select records option on a blank question", () => {
    const s1 = applyMockTransition(
      freshState(),
      { type: "select", questionIndex: 0, optionIndex: 2 },
      NOW,
    );
    expect(s1.questions[0]!.selected_option_index).toBe(2);
  });

  it("select on non-blank throws InvalidTransition", () => {
    let s = freshState();
    s = applyMockTransition(s, { type: "select", questionIndex: 0, optionIndex: 1 }, NOW);
    expect(() =>
      applyMockTransition(s, { type: "select", questionIndex: 0, optionIndex: 2 }, NOW),
    ).toThrow(InvalidTransition);
  });

  it("change overwrites an existing selection", () => {
    let s = freshState();
    s = applyMockTransition(s, { type: "select", questionIndex: 0, optionIndex: 1 }, NOW);
    s = applyMockTransition(s, { type: "change", questionIndex: 0, optionIndex: 3 }, NOW);
    expect(s.questions[0]!.selected_option_index).toBe(3);
  });

  it("change on a blank question throws (use select)", () => {
    expect(() =>
      applyMockTransition(
        freshState(),
        { type: "change", questionIndex: 0, optionIndex: 2 },
        NOW,
      ),
    ).toThrow(InvalidTransition);
  });

  it("eliminate adds the option, idempotent on repeat", () => {
    let s = freshState();
    s = applyMockTransition(
      s,
      { type: "eliminate", questionIndex: 0, optionIndex: 2 },
      NOW,
    );
    s = applyMockTransition(
      s,
      { type: "eliminate", questionIndex: 0, optionIndex: 2 },
      NOW,
    );
    expect(s.questions[0]!.eliminated_option_indices).toEqual([2]);
  });

  it("eliminate undo removes the option", () => {
    let s = freshState();
    s = applyMockTransition(
      s,
      { type: "eliminate", questionIndex: 0, optionIndex: 1 },
      NOW,
    );
    s = applyMockTransition(
      s,
      { type: "eliminate", questionIndex: 0, optionIndex: 2 },
      NOW,
    );
    s = applyMockTransition(
      s,
      { type: "eliminate", questionIndex: 0, optionIndex: 1, undo: true },
      NOW,
    );
    expect(s.questions[0]!.eliminated_option_indices).toEqual([2]);
  });

  it("flag adds index to flagged set; unflag removes it", () => {
    let s = freshState();
    s = applyMockTransition(s, { type: "flag", questionIndex: 1, flagged: true }, NOW);
    expect(s.flagged_question_indices).toEqual([1]);
    expect(s.questions[1]!.flagged).toBe(true);
    s = applyMockTransition(s, { type: "flag", questionIndex: 1, flagged: false }, NOW);
    expect(s.flagged_question_indices).toEqual([]);
  });

  it("navigate updates current_question_index and visited_count of target", () => {
    const s = applyMockTransition(
      freshState(5),
      { type: "navigate", toIndex: 4, reason: "jump" },
      NOW,
    );
    expect(s.current_question_index).toBe(4);
    expect(s.questions[4]!.visited_count).toBe(1);
  });

  it("rejects out-of-range index", () => {
    expect(() =>
      applyMockTransition(freshState(3), { type: "view", questionIndex: 99 }, NOW),
    ).toThrow(InvalidTransition);
    expect(() =>
      applyMockTransition(
        freshState(3),
        { type: "navigate", toIndex: -1, reason: "jump" },
        NOW,
      ),
    ).toThrow(InvalidTransition);
  });

  it("rejects transition on a submitted session", () => {
    const s = { ...freshState(), status: "submitted" as const };
    expect(() =>
      applyMockTransition(s, { type: "view", questionIndex: 0 }, NOW),
    ).toThrow(InvalidTransition);
  });

  it("does not mutate the input state object", () => {
    const before = freshState();
    const beforeJson = JSON.stringify(before);
    applyMockTransition(before, { type: "select", questionIndex: 0, optionIndex: 1 }, NOW);
    expect(JSON.stringify(before)).toBe(beforeJson);
  });
});

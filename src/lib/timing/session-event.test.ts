import { describe, it, expect } from "vitest";
import { shouldLog } from "./session-event";

describe("shouldLog (spec §2.13 logging policy)", () => {
  describe("mock and diagnostic contexts log everything", () => {
    const allEvents = [
      "question_viewed", "answer_selected", "answer_changed",
      "option_eliminated", "option_eliminated_undone",
      "question_flagged", "question_unflagged",
      "navigation_next", "navigation_previous", "navigation_jump",
      "pause", "resume", "submit", "expire", "abandon",
    ] as const;

    it.each(allEvents)("mock + %s → log", (eventType) => {
      expect(shouldLog("mock", eventType)).toBe(true);
    });
    it.each(allEvents)("diagnostic + %s → log", (eventType) => {
      expect(shouldLog("diagnostic", eventType)).toBe(true);
    });
  });

  describe("practice/drill/pacing_trainer log only the lightweight set", () => {
    const lightContexts = ["pacing_trainer", "drill"] as const;
    const allowed = ["question_viewed", "answer_selected", "submit"] as const;
    const disallowed = [
      "answer_changed", "option_eliminated", "option_eliminated_undone",
      "question_flagged", "question_unflagged",
      "navigation_next", "navigation_previous", "navigation_jump",
      "pause", "resume", "expire", "abandon",
    ] as const;

    for (const ctx of lightContexts) {
      it.each(allowed)(`${ctx} + %s → log`, (eventType) => {
        expect(shouldLog(ctx, eventType)).toBe(true);
      });
      it.each(disallowed)(`${ctx} + %s → NO log`, (eventType) => {
        expect(shouldLog(ctx, eventType)).toBe(false);
      });
    }
  });
});

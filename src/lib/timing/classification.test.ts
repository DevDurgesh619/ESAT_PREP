import { describe, it, expect } from "vitest";
import { classifyOutcome } from "./classification";

describe("classifyOutcome — five-way classification per spec §6.3", () => {
  it("correct + within target → correct_fast", () => {
    expect(
      classifyOutcome({
        outcome: "correct",
        selectedOptionIndex: 1,
        correctOptionIndex: 1,
        wasWithinTarget: true,
        wasMarkedGuess: false,
      }),
    ).toBe("correct_fast");
  });

  it("correct + over target → correct_slow", () => {
    expect(
      classifyOutcome({
        outcome: "correct",
        selectedOptionIndex: 1,
        correctOptionIndex: 1,
        wasWithinTarget: false,
        wasMarkedGuess: false,
      }),
    ).toBe("correct_slow");
  });

  it("wrong + within + not guessed → wrong_fast", () => {
    expect(
      classifyOutcome({
        outcome: "incorrect",
        selectedOptionIndex: 0,
        correctOptionIndex: 1,
        wasWithinTarget: true,
        wasMarkedGuess: false,
      }),
    ).toBe("wrong_fast");
  });

  it("wrong + within + marked guess → wrong_strategic_abandon", () => {
    expect(
      classifyOutcome({
        outcome: "incorrect",
        selectedOptionIndex: 0,
        correctOptionIndex: 1,
        wasWithinTarget: true,
        wasMarkedGuess: true,
      }),
    ).toBe("wrong_strategic_abandon");
  });

  it("wrong + over target → wrong_slow (regardless of guess flag)", () => {
    expect(
      classifyOutcome({
        outcome: "incorrect",
        selectedOptionIndex: 0,
        correctOptionIndex: 1,
        wasWithinTarget: false,
        wasMarkedGuess: false,
      }),
    ).toBe("wrong_slow");
    expect(
      classifyOutcome({
        outcome: "incorrect",
        selectedOptionIndex: 0,
        correctOptionIndex: 1,
        wasWithinTarget: false,
        wasMarkedGuess: true,
      }),
    ).toBe("wrong_slow");
  });

  it("outcome='flagged_unanswered' → unanswered", () => {
    expect(
      classifyOutcome({
        outcome: "flagged_unanswered",
        selectedOptionIndex: null,
        correctOptionIndex: 1,
        wasWithinTarget: true,
        wasMarkedGuess: false,
      }),
    ).toBe("unanswered");
  });

  it("outcome='skipped' → unanswered (user explicitly skipped)", () => {
    expect(
      classifyOutcome({
        outcome: "skipped",
        selectedOptionIndex: null,
        correctOptionIndex: 1,
        wasWithinTarget: true,
        wasMarkedGuess: false,
      }),
    ).toBe("unanswered");
  });

  it("outcome='time_expired' → unanswered EVEN IF selected matches correct", () => {
    expect(
      classifyOutcome({
        outcome: "time_expired",
        selectedOptionIndex: 1,
        correctOptionIndex: 1,
        wasWithinTarget: false,
        wasMarkedGuess: false,
      }),
    ).toBe("unanswered");
  });

  it("marked-guess + correct stays correct_fast/correct_slow (guess flag only matters for wrong-within)", () => {
    expect(
      classifyOutcome({
        outcome: "correct",
        selectedOptionIndex: 1,
        correctOptionIndex: 1,
        wasWithinTarget: true,
        wasMarkedGuess: true,
      }),
    ).toBe("correct_fast");
    expect(
      classifyOutcome({
        outcome: "correct",
        selectedOptionIndex: 1,
        correctOptionIndex: 1,
        wasWithinTarget: false,
        wasMarkedGuess: true,
      }),
    ).toBe("correct_slow");
  });

});

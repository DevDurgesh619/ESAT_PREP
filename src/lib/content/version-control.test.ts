import { describe, it, expect } from "vitest";
import { diffVersioned } from "./version-control";
import type { ItemCandidate } from "./candidate";
import type { ContentItemVersion } from "@/db/schema/content";

function makeVersion(): ContentItemVersion {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    contentItemId: "00000000-0000-0000-0000-000000000002",
    versionNumber: 1,
    questionBody: "What is 2+2?",
    questionImagePath: null,
    optionsTableImagePath: null,
    options: [
      { index: 0, body: "3", trap_classification: "arithmetic_error" },
      { index: 1, body: "4", trap_classification: "correct" },
      { index: 2, body: "5", trap_classification: "arithmetic_error" },
      { index: 3, body: "6", trap_classification: "distractor" },
    ],
    correctOptionIndex: 1,
    explanationFast: "Add.",
    explanationFull: "Two plus two is four.",
    explanationTraps: "Off-by-one.",
    targetSeconds: 89,
    createdAt: new Date(),
    createdBy: "00000000-0000-0000-0000-000000000003",
    changeSummary: "Initial",
    isCurrent: true,
  };
}

function makeCandidate(): ItemCandidate {
  const v = makeVersion();
  return {
    externalId: "test_q01",
    itemType: "exam_item",
    module: "m1",
    primaryTopicSlug: "m1.number.index_laws",
    secondaryTopicSlugs: [],
    difficultyBand: "easy",
    calculatorRisk: "low",
    guessEliminability: "medium",
    jeeOverlap: "full",
    ibOverlap: "full",
    aLevelOverlap: "full",
    courseRelevance: [],
    source: "engaa_section_1",
    sourceYear: 2023,
    sourcePaperRef: null,
    sourceUrl: null,
    sourceLicenseStatus: "official_specimen_unlicensed",
    reusabilityRating: "use_as_is",
    defaultTargetSeconds: v.targetSeconds,
    questionBody: v.questionBody,
    questionImagePath: v.questionImagePath,
    optionsTableImagePath: v.optionsTableImagePath,
    options: v.options,
    correctOptionIndex: v.correctOptionIndex!,
    explanationFast: v.explanationFast,
    explanationFull: v.explanationFull,
    explanationTraps: v.explanationTraps,
    targetSeconds: v.targetSeconds,
    expectedImages: [],
  };
}

describe("diffVersioned — no-change cases", () => {
  it("identical fields → no-change", () => {
    expect(diffVersioned(makeVersion(), makeCandidate())).toBe("no-change");
  });

  it("non-versioned candidate change → still no-change (only versioned fields are compared)", () => {
    const c = makeCandidate();
    c.difficultyBand = "hard";
    c.calculatorRisk = "high";
    c.sourcePaperRef = "different ref";
    expect(diffVersioned(makeVersion(), c)).toBe("no-change");
  });
});

describe("diffVersioned — new-version cases", () => {
  it("question_body change", () => {
    const c = makeCandidate();
    c.questionBody = "What is 2+3?";
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("correct_option_index change", () => {
    const c = makeCandidate();
    c.correctOptionIndex = 2;
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("target_seconds change", () => {
    const c = makeCandidate();
    c.targetSeconds = 120;
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it.each([
    "explanationFast",
    "explanationFull",
    "explanationTraps",
  ] as const)("%s change", (key) => {
    const c = makeCandidate();
    (c as unknown as Record<string, string | null>)[key] = "different text";
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("options body change", () => {
    const c = makeCandidate();
    c.options = [...c.options];
    c.options[0] = { ...c.options[0]!, body: "different" };
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("options trap_classification change", () => {
    const c = makeCandidate();
    c.options = c.options.map((o, i) =>
      i === 0 ? { ...o, trap_classification: "concept_error" as const } : o,
    );
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("options length change", () => {
    const c = makeCandidate();
    c.options = c.options.slice(0, 3);
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("question_image_path added", () => {
    const c = makeCandidate();
    c.questionImagePath = "engaa_2023/q01.png";
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("options_table_image_path added", () => {
    const c = makeCandidate();
    c.optionsTableImagePath =
      "/api/content-image/engaa_2018_section_1/q14_OptionTable.png";
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });

  it("option image_path added", () => {
    const c = makeCandidate();
    c.options = c.options.map((o, i) =>
      i === 0 ? { ...o, image_path: "engaa_2023/q01_opt_a.png" } : o,
    );
    expect(diffVersioned(makeVersion(), c)).toBe("new-version");
  });
});

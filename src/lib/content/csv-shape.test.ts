import { describe, it, expect } from "vitest";
import { csvRowSchema, splitCommaCell } from "./csv-shape";
import { rowToCandidate } from "./candidate";

const baseRow = () => ({
  content_item_external_id: "test_q01",
  item_type: "exam_item",
  module: "m1",
  primary_topic_slug: "m1.number.index_laws",
  secondary_topic_slugs: "",
  difficulty_band: "easy",
  calculator_risk: "low",
  guess_eliminability: "medium",
  jee_overlap: "full",
  ib_overlap: "full",
  a_level_overlap: "full",
  course_relevance: "",
  source: "engaa_section_1",
  source_year: "2023",
  source_paper_ref: "Q1",
  source_url: "https://example.test",
  source_license_status: "official_specimen_unlicensed",
  reusability_rating: "use_as_is",
  default_target_seconds: "89",
  question_body: "What is 2 + 2?",
  option_0: "3", option_1: "4", option_2: "5", option_3: "6", option_4: "",
  option_5: "", option_6: "", option_7: "",
  correct_option_index: "1",
  trap_classification_0: "arithmetic_error",
  trap_classification_1: "correct",
  trap_classification_2: "arithmetic_error",
  trap_classification_3: "distractor",
  trap_classification_4: "", trap_classification_5: "",
  trap_classification_6: "", trap_classification_7: "",
  explanation_fast: "Add.",
  explanation_full: "Two plus two is four.",
  explanation_traps: "Off-by-one.",
});

describe("csvRowSchema", () => {
  it("parses a valid row with 4 options", () => {
    const r = csvRowSchema.safeParse(baseRow());
    expect(r.success).toBe(true);
  });

  it("requires content_item_external_id", () => {
    const row = baseRow();
    row.content_item_external_id = "";
    expect(csvRowSchema.safeParse(row).success).toBe(false);
  });

  it("rejects unknown enum values", () => {
    const row = baseRow();
    (row as any).module = "history";
    expect(csvRowSchema.safeParse(row).success).toBe(false);
  });
});

describe("splitCommaCell", () => {
  it("returns [] for empty / undefined", () => {
    expect(splitCommaCell("")).toEqual([]);
    expect(splitCommaCell(undefined)).toEqual([]);
  });
  it("trims and drops empties", () => {
    expect(splitCommaCell("a, b ,, c")).toEqual(["a", "b", "c"]);
  });
});

describe("rowToCandidate (variable option counts)", () => {
  it("4 options end-padded with empty cells", () => {
    const row = csvRowSchema.parse(baseRow());
    const c = rowToCandidate(row);
    expect(c.options).toHaveLength(4);
    expect(c.correctOptionIndex).toBe(1);
    expect(c.options[1]!.trap_classification).toBe("correct");
  });

  it("8 options (ENGAA-style A–H)", () => {
    const r = baseRow();
    Object.assign(r, {
      option_0: "A", option_1: "B", option_2: "C", option_3: "D",
      option_4: "E", option_5: "F", option_6: "G", option_7: "H",
      trap_classification_0: "distractor",
      trap_classification_1: "distractor",
      trap_classification_2: "distractor",
      trap_classification_3: "distractor",
      trap_classification_4: "distractor",
      trap_classification_5: "correct",
      trap_classification_6: "distractor",
      trap_classification_7: "distractor",
      correct_option_index: "5",
    });
    const c = rowToCandidate(csvRowSchema.parse(r));
    expect(c.options).toHaveLength(8);
    expect(c.correctOptionIndex).toBe(5);
  });

  it("rejects gap-in-middle (option_2 empty but option_3 non-empty)", () => {
    const r = baseRow();
    Object.assign(r, { option_2: "", trap_classification_2: "" });
    expect(() => rowToCandidate(csvRowSchema.parse(r))).toThrow(/gap/);
  });

  it("parses comma-separated secondary slugs", () => {
    const r = baseRow();
    r.secondary_topic_slugs = "m1.algebra.simplifying_expressions, m1.algebra.rearranging_formulae";
    const c = rowToCandidate(csvRowSchema.parse(r));
    expect(c.secondaryTopicSlugs).toEqual([
      "m1.algebra.simplifying_expressions",
      "m1.algebra.rearranging_formulae",
    ]);
  });

  it("parses empty course_relevance as empty array", () => {
    const c = rowToCandidate(csvRowSchema.parse(baseRow()));
    expect(c.courseRelevance).toEqual([]);
  });
});

describe("rowToCandidate (Stage UI.2 image columns)", () => {
  it("defaults image fields to null/absent when columns are missing", () => {
    const c = rowToCandidate(csvRowSchema.parse(baseRow()));
    expect(c.questionImagePath).toBeNull();
    expect(c.options.every((o) => o.image_path === undefined)).toBe(true);
  });

  it("threads a question diagram and a per-option diagram through", () => {
    const r = baseRow();
    Object.assign(r, {
      question_image_path: "engaa_2023/q01_circuit.png",
      option_2_image_path: "engaa_2023/q01_opt_c.png",
    });
    const c = rowToCandidate(csvRowSchema.parse(r));
    expect(c.questionImagePath).toBe("engaa_2023/q01_circuit.png");
    expect(c.options[2]!.image_path).toBe("engaa_2023/q01_opt_c.png");
    expect(c.options[0]!.image_path).toBeUndefined();
  });

  it("accepts an image-only option (empty body but image present)", () => {
    const r = baseRow();
    Object.assign(r, {
      option_0: "", option_1: "", option_2: "", option_3: "",
      option_0_image_path: "g/a.png", option_1_image_path: "g/b.png",
      option_2_image_path: "g/c.png", option_3_image_path: "g/d.png",
      trap_classification_0: "distractor", trap_classification_1: "correct",
      trap_classification_2: "distractor", trap_classification_3: "distractor",
      correct_option_index: "1",
    });
    const c = rowToCandidate(csvRowSchema.parse(r));
    expect(c.options).toHaveLength(4);
    expect(c.options[1]!.body).toBe("");
    expect(c.options[1]!.image_path).toBe("g/b.png");
  });
});

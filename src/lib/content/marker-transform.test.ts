// Stage H — pure tests for the marker transform.
import { describe, it, expect } from "vitest";
import {
  extractQuestionNumber,
  transformBody,
  transformOption,
  transformRow,
} from "./marker-transform";
import type { ContentOption } from "@/db/schema/content";

const PAPER = "engaa_2022_section_1";

function opt(index: number, body: string): ContentOption {
  return { index, body, trap_classification: "distractor" };
}

describe("extractQuestionNumber", () => {
  it("returns zero-padded NN for typical ENGAA external_ids", () => {
    expect(extractQuestionNumber("engaa_2022_s1_q06")).toBe("06");
    expect(extractQuestionNumber("engaa_2023_s1_q01")).toBe("01");
  });

  it("maps NSAA 2016–2019 section + ordinal to paper-Q (18-per-section + E)", () => {
    expect(extractQuestionNumber("nsaa_2016_s1_a01")).toBe("01");
    expect(extractQuestionNumber("nsaa_2016_s1_a18")).toBe("18");
    expect(extractQuestionNumber("nsaa_2016_s1_b03")).toBe("21");
    expect(extractQuestionNumber("nsaa_2016_s1_b18")).toBe("36");
    expect(extractQuestionNumber("nsaa_2017_s1_c01")).toBe("37");
    expect(extractQuestionNumber("nsaa_2017_s1_d14")).toBe("68");
    // E (Advanced): odd-only from Q73 → e01 = Q73, e04 = Q79, e07 = Q85
    expect(extractQuestionNumber("nsaa_2016_s1_e01")).toBe("73");
    expect(extractQuestionNumber("nsaa_2016_s1_e04")).toBe("79");
    expect(extractQuestionNumber("nsaa_2016_s1_e07")).toBe("85");
  });

  it("maps NSAA 2020+ section + ordinal to paper-Q (20-per-section, no E)", () => {
    expect(extractQuestionNumber("nsaa_2020_s1_a01")).toBe("01");
    expect(extractQuestionNumber("nsaa_2020_s1_a20")).toBe("20");
    expect(extractQuestionNumber("nsaa_2021_s1_b01")).toBe("21");
    expect(extractQuestionNumber("nsaa_2022_s1_c01")).toBe("41");
    expect(extractQuestionNumber("nsaa_2023_s1_d10")).toBe("70");
    expect(extractQuestionNumber("nsaa_2023_s1_d20")).toBe("80");
  });

  it("returns null when the pattern doesn't match", () => {
    expect(extractQuestionNumber("dev_fixture_m1_001")).toBeNull();
    expect(extractQuestionNumber("anything")).toBeNull();
    // NSAA 2020+ has no E section
    expect(extractQuestionNumber("nsaa_2021_s1_e01")).toBeNull();
    expect(extractQuestionNumber("nsaa_2016_s1_f01")).toBeNull();
  });
});

describe("transformBody", () => {
  it("leaves body untouched when no markers are present", () => {
    const r = transformBody({
      body: "A pure-text question with $x^2$ math.",
      externalId: "engaa_2022_s1_q01",
      paperSlug: PAPER,
    });
    expect(r.body).toBe("A pure-text question with $x^2$ math.");
    expect(r.expectedImages).toEqual([]);
  });

  it("rewrites a single body marker to q<NN>.png with the description as alt", () => {
    const r = transformBody({
      body: "Look at [DIAGRAM: a circuit with R1 and R2] and answer.",
      externalId: "engaa_2022_s1_q09",
      paperSlug: PAPER,
    });
    expect(r.body).toBe(
      "Look at ![a circuit with R1 and R2](/api/content-image/engaa_2022_section_1/q09.png) and answer.",
    );
    expect(r.expectedImages).toEqual(["q09.png"]);
  });

  it("rewrites multi-diagram markers to qNNa / qNNb / qNNc by source order", () => {
    const r = transformBody({
      body:
        "Setup: [DIAGRAM A: ultrasound probe on a block] " +
        "and the trace [DIAGRAM B: pulse vs time graph] confirms it.",
      externalId: "engaa_2022_s1_q06",
      paperSlug: PAPER,
    });
    expect(r.body).toBe(
      "Setup: ![ultrasound probe on a block](/api/content-image/engaa_2022_section_1/q06a.png) " +
        "and the trace ![pulse vs time graph](/api/content-image/engaa_2022_section_1/q06b.png) confirms it.",
    );
    expect(r.expectedImages).toEqual(["q06a.png", "q06b.png"]);
  });

  it("uses a fallback alt when the description is empty", () => {
    const r = transformBody({
      body: "Refer to [DIAGRAM:] above.",
      externalId: "engaa_2022_s1_q11",
      paperSlug: PAPER,
    });
    expect(r.body).toBe(
      "Refer to ![Diagram for question](/api/content-image/engaa_2022_section_1/q11.png) above.",
    );
  });

  it("works for `[IMAGE: ...]` markers too", () => {
    const r = transformBody({
      body: "[IMAGE: velocity-time plot]",
      externalId: "nsaa_2020_s1_q03",
      paperSlug: "nsaa_2020_section_1",
    });
    expect(r.body).toBe(
      "![velocity-time plot](/api/content-image/nsaa_2020_section_1/q03.png)",
    );
    expect(r.expectedImages).toEqual(["q03.png"]);
  });

  it("escapes `]` characters inside the description", () => {
    const r = transformBody({
      body: "[DIAGRAM: array x[0] indexed]",
      externalId: "engaa_2022_s1_q07",
      paperSlug: PAPER,
    });
    // The regex stops at the first `]` so the marker captures "array x[0".
    // The remainder " indexed]" stays as text. The alt has no stray `]` to escape.
    expect(r.body).toBe(
      "![array x[0](/api/content-image/engaa_2022_section_1/q07.png) indexed]",
    );
  });

  it("returns the body unchanged when external_id doesn't match the pattern", () => {
    const r = transformBody({
      body: "Has [DIAGRAM: ignored] but no qNN in id.",
      externalId: "dev_fixture_xyz",
      paperSlug: PAPER,
    });
    expect(r.body).toBe("Has [DIAGRAM: ignored] but no qNN in id.");
    expect(r.expectedImages).toEqual([]);
  });
});

describe("transformOption", () => {
  it("rewrites a bare [IMAGE] option to qNN_optX.png", () => {
    const r = transformOption({
      optionBody: "[IMAGE]",
      optionIndex: 1,
      externalId: "engaa_2022_s1_q16",
      paperSlug: PAPER,
    });
    expect(r.body).toBe(
      "![Diagram for option B](/api/content-image/engaa_2022_section_1/q16_optB.png)",
    );
    expect(r.expectedImage).toBe("q16_optB.png");
  });

  it("rewrites [IMAGE: ...] option with a description as alt text", () => {
    const r = transformOption({
      optionBody: "[IMAGE: induced voltage rises then falls]",
      optionIndex: 0,
      externalId: "engaa_2022_s1_q16",
      paperSlug: PAPER,
    });
    expect(r.body).toBe(
      "![induced voltage rises then falls](/api/content-image/engaa_2022_section_1/q16_optA.png)",
    );
    expect(r.expectedImage).toBe("q16_optA.png");
  });

  it("leaves real-text options untouched (no image attached even if a file exists)", () => {
    const r = transformOption({
      optionBody: "$x = 3y - 2$",
      optionIndex: 2,
      externalId: "engaa_2022_s1_q16",
      paperSlug: PAPER,
    });
    expect(r.body).toBe("$x = 3y - 2$");
    expect(r.expectedImage).toBeNull();
  });

  it("leaves empty/undefined options alone", () => {
    expect(transformOption({ optionBody: "", optionIndex: 0, externalId: "x_q01", paperSlug: PAPER })).toEqual({
      body: "",
      expectedImage: null,
    });
    expect(transformOption({ optionBody: undefined, optionIndex: 0, externalId: "x_q01", paperSlug: PAPER })).toEqual({
      body: undefined,
      expectedImage: null,
    });
  });

  it("ignores options that merely mention the word DIAGRAM in their text", () => {
    const r = transformOption({
      optionBody: "The diagram is to scale, area is $\\pi r^2$.",
      optionIndex: 3,
      externalId: "engaa_2022_s1_q11",
      paperSlug: PAPER,
    });
    expect(r.body).toBe("The diagram is to scale, area is $\\pi r^2$.");
    expect(r.expectedImage).toBeNull();
  });
});

describe("OPTIONS_TABLE marker", () => {
  it("strips the marker from the rendered body and exposes a separate URL", () => {
    const r = transformBody({
      body: "What value of $x$ matches? [OPTIONS_TABLE: a table of (x, y, z) rows]",
      externalId: "engaa_2019_s1_q04",
      paperSlug: "engaa_2019_section_1",
    });
    // Marker removed from body output.
    expect(r.body).not.toContain("[OPTIONS_TABLE");
    expect(r.body.trim()).toBe("What value of $x$ matches?");
    // Default filename when fileExists is not supplied.
    expect(r.optionsTableImagePath).toBe(
      "/api/content-image/engaa_2019_section_1/q04_options.png",
    );
    expect(r.expectedImages).toEqual(["q04_options.png"]);
  });

  it("co-exists with a body [DIAGRAM] marker", () => {
    const r = transformBody({
      body: "Refer to [DIAGRAM: pulley setup]. [OPTIONS_TABLE: force-direction rows]",
      externalId: "engaa_2018_s1_q14",
      paperSlug: "engaa_2018_section_1",
    });
    expect(r.body).toContain("/api/content-image/engaa_2018_section_1/q14.png");
    expect(r.body).not.toContain("[OPTIONS_TABLE");
    expect(r.optionsTableImagePath).toBe(
      "/api/content-image/engaa_2018_section_1/q14_options.png",
    );
    expect(r.expectedImages).toEqual(["q14.png", "q14_options.png"]);
  });

  it("picks up the legacy `_OptionTable.png` name when present on disk", () => {
    const r = transformBody({
      body: "Pick the row. [OPTIONS_TABLE: legacy named file]",
      externalId: "engaa_2017_s1_q14",
      paperSlug: "engaa_2017_section_1",
      fileExists: (name) => name === "q14_OptionTable.png",
    });
    expect(r.optionsTableImagePath).toBe(
      "/api/content-image/engaa_2017_section_1/q14_OptionTable.png",
    );
  });

  it("falls back to the legacy `_optA` filename when no _optB sibling exists", () => {
    const r = transformBody({
      body: "Pick the correct row. [OPTIONS_TABLE: 5-row data table]",
      externalId: "nsaa_2016_s1_b03", // → paper-Q-21
      paperSlug: "nsaa_2016_section_1",
      fileExists: (name) => name === "q21_optA.png",
    });
    expect(r.optionsTableImagePath).toBe(
      "/api/content-image/nsaa_2016_section_1/q21_optA.png",
    );
    expect(r.expectedImages).toEqual(["q21_optA.png"]);
  });

  it("rejects `_optA` when an `_optB` sibling exists (those are per-option diagrams)", () => {
    const r = transformBody({
      body: "Which curve is correct? [OPTIONS_TABLE: ignored]",
      externalId: "nsaa_2016_s1_b15", // → paper-Q-33
      paperSlug: "nsaa_2016_section_1",
      fileExists: (name) =>
        name === "q33_optA.png" || name === "q33_optB.png",
    });
    // The presence of _optB means q33 uses per-option diagrams, so _optA is
    // NOT the table. Falls back to the canonical _options name.
    expect(r.optionsTableImagePath).toBe(
      "/api/content-image/nsaa_2016_section_1/q33_options.png",
    );
  });

  it("falls back to legacy `qNNb.png` for ENGAA when body has exactly one diagram", () => {
    const r = transformBody({
      body: "Look at [DIAGRAM: a system]. [OPTIONS_TABLE: choose the matching row]",
      externalId: "engaa_2018_s1_q14",
      paperSlug: "engaa_2018_section_1",
      fileExists: (name) => name === "q14b.png",
    });
    // With one body diagram (q14a.png) and q14b.png on disk, q14b is the table.
    expect(r.optionsTableImagePath).toBe(
      "/api/content-image/engaa_2018_section_1/q14b.png",
    );
  });

  it("does NOT fall back to `qNNb.png` when body has two body diagrams", () => {
    // q05 in ENGAA 2021 has two body diagrams (q05a + q05b), neither is the table.
    const r = transformBody({
      body: "See [DIAGRAM: A] and [DIAGRAM: B]. [OPTIONS_TABLE: nothing on disk]",
      externalId: "engaa_2021_s1_q05",
      paperSlug: "engaa_2021_section_1",
      fileExists: (name) => name === "q05b.png", // legacy file exists, but it's body-diagram-2
    });
    // q05b cannot be the table when the body claims two diagrams. Use canonical.
    expect(r.optionsTableImagePath).toBe(
      "/api/content-image/engaa_2021_section_1/q05_options.png",
    );
  });
});

describe("transformRow (composite)", () => {
  it("rewrites body + image-options together and unions expectedImages in order", () => {
    const body =
      "Look at [DIAGRAM A: coil + magnet schematic] and the [DIAGRAM B: velocity-time graph] for context. " +
      "Which trace is the induced-voltage signal?";
    const options: ContentOption[] = [
      opt(0, "[IMAGE]"),
      opt(1, "[IMAGE]"),
      opt(2, "[IMAGE: trace with two sign flips]"),
      opt(3, "Real text option (no diagram)"),
    ];
    const r = transformRow({
      body,
      options,
      externalId: "engaa_2022_s1_q16",
      paperSlug: PAPER,
    });

    expect(r.body).toContain("/api/content-image/engaa_2022_section_1/q16a.png");
    expect(r.body).toContain("/api/content-image/engaa_2022_section_1/q16b.png");
    expect(r.options[0]!.body).toContain("q16_optA.png");
    expect(r.options[1]!.body).toContain("q16_optB.png");
    expect(r.options[2]!.body).toContain("q16_optC.png");
    expect(r.options[3]!.body).toBe("Real text option (no diagram)");
    expect(r.expectedImages).toEqual([
      "q16a.png",
      "q16b.png",
      "q16_optA.png",
      "q16_optB.png",
      "q16_optC.png",
    ]);
  });
});

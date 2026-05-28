// CSV row → ItemCandidate (the canonical pre-DB shape consumed by the importer).
// Pure transformation; no DB calls. Validation that requires DB lookups
// (topic slugs, course IDs) lives in topic-resolver / validation.
import { trapClassificationSchema, splitCommaCell, type CsvRow } from "./csv-shape";
import type { ContentOption } from "@/db/schema/content";
import type { Module } from "@/db/enums";
import { transformRow, type FileExists } from "./marker-transform";

export type RowToCandidateOptions = {
  /**
   * Stage H — when supplied, inline `[DIAGRAM …]` / `[IMAGE …]` /
   * `[OPTIONS_TABLE …]` markers in question_body and any `[IMAGE]` option
   * are rewritten to markdown images referencing the content-image API
   * route. The paper-slug becomes part of the URL:
   * `/api/content-image/<paperSlug>/<filename>`.
   *
   * When omitted, behavior is identical to pre-Stage-H — markers stay as
   * text. The existing ENGAA 2023 integration test relies on this default.
   */
  paperSlug?: string;
  /**
   * Stage H — disk-presence predicate used to resolve the options-table
   * filename across the three supported conventions
   * (`qNN_OptionTable.png`, `qNN_optA.png` w/o sibling, `qNNb.png`). When
   * omitted, the transform always emits the canonical `qNN_OptionTable.png`
   * name (which the importer will then warn about if missing).
   */
  fileExists?: FileExists;
};

export type ItemCandidate = {
  externalId: string;
  itemType: "exam_item" | "drill_item" | "lesson";
  module: Module;
  primaryTopicSlug: string;
  secondaryTopicSlugs: string[];

  difficultyBand: "easy" | "medium" | "hard" | "unrated";
  calculatorRisk: "none" | "low" | "medium" | "high";
  guessEliminability: "easy" | "medium" | "hard" | "na";
  jeeOverlap: "full" | "partial" | "none" | "na";
  ibOverlap: "full" | "partial" | "none" | "na";
  aLevelOverlap: "full" | "partial" | "none" | "na";

  courseRelevance: string[];

  source:
    | "esat_specimen" | "esat_sample" | "engaa_section_1"
    | "nsaa_section_1" | "pat" | "wallick_original";
  sourceYear: number | null;
  sourcePaperRef: string | null;
  sourceUrl: string | null;
  sourceLicenseStatus:
    | "public_domain" | "official_specimen_unlicensed"
    | "licensed" | "wallick_original" | "unknown_pending_review";
  reusabilityRating: CsvRow["reusability_rating"] | null;

  defaultTargetSeconds: number;

  // Versioned fields (everything below changes => new ContentItemVersion).
  questionBody: string;
  questionImagePath: string | null;
  /**
   * Stage H — full `/api/content-image/<slug>/<filename>` URL when the
   * body carried an `[OPTIONS_TABLE]` marker. Null otherwise. The renderer
   * shows this image above the lettered option buttons.
   */
  optionsTableImagePath: string | null;
  options: ContentOption[];
  correctOptionIndex: number;
  explanationFast: string | null;
  explanationFull: string | null;
  explanationTraps: string | null;
  targetSeconds: number;

  /**
   * Stage H — filenames the marker transform expects to find under
   * `<images-root>/<paperSlug>_images/`. Populated only when a `paperSlug`
   * was provided to `rowToCandidate`. The importer uses this list to emit
   * file-existence warnings; missing files don't block the import.
   */
  expectedImages: string[];
};

export function rowToCandidate(
  row: CsvRow,
  opts: RowToCandidateOptions = {},
): ItemCandidate {
  const rawOptions = buildOptions(row);

  // Stage H — when a paperSlug is provided, rewrite body + option markers
  // into markdown images. Otherwise, content passes through unchanged.
  let questionBody = row.question_body;
  let options = rawOptions;
  let expectedImages: string[] = [];
  let optionsTableImagePath: string | null = null;
  if (opts.paperSlug) {
    const transformed = transformRow({
      body: row.question_body,
      options: rawOptions,
      externalId: row.content_item_external_id,
      paperSlug: opts.paperSlug,
      fileExists: opts.fileExists,
    });
    questionBody = transformed.body;
    options = transformed.options;
    expectedImages = transformed.expectedImages;
    optionsTableImagePath = transformed.optionsTableImagePath;
  }

  return {
    externalId: row.content_item_external_id,
    itemType: row.item_type,
    module: row.module,
    primaryTopicSlug: row.primary_topic_slug,
    secondaryTopicSlugs: splitCommaCell(row.secondary_topic_slugs),

    difficultyBand: row.difficulty_band,
    calculatorRisk: row.calculator_risk,
    guessEliminability: row.guess_eliminability,
    jeeOverlap: row.jee_overlap,
    ibOverlap: row.ib_overlap,
    aLevelOverlap: row.a_level_overlap,

    courseRelevance: splitCommaCell(row.course_relevance),

    source: row.source,
    sourceYear: row.source_year,
    sourcePaperRef: row.source_paper_ref ?? null,
    sourceUrl: row.source_url ?? null,
    sourceLicenseStatus: row.source_license_status,
    reusabilityRating: row.reusability_rating ?? null,

    defaultTargetSeconds: row.default_target_seconds,

    questionBody,
    questionImagePath: row.question_image_path ?? null,
    optionsTableImagePath,
    options,
    correctOptionIndex: row.correct_option_index,
    explanationFast: row.explanation_fast ?? null,
    explanationFull: row.explanation_full ?? null,
    explanationTraps: row.explanation_traps ?? null,
    targetSeconds: row.default_target_seconds,
    expectedImages,
  };
}

function buildOptions(row: CsvRow): ContentOption[] {
  const out: ContentOption[] = [];
  const optionFields = [
    row.option_0, row.option_1, row.option_2, row.option_3,
    row.option_4, row.option_5, row.option_6, row.option_7,
  ];
  const trapFields = [
    row.trap_classification_0, row.trap_classification_1, row.trap_classification_2, row.trap_classification_3,
    row.trap_classification_4, row.trap_classification_5, row.trap_classification_6, row.trap_classification_7,
  ];
  const imageFields = [
    row.option_0_image_path, row.option_1_image_path, row.option_2_image_path, row.option_3_image_path,
    row.option_4_image_path, row.option_5_image_path, row.option_6_image_path, row.option_7_image_path,
  ];
  // An option "exists" if it has a body OR an image (image-only options — e.g.
  // "which graph?" — are common in ESAT/NSAA diagram questions).
  const hasContent = (i: number) =>
    (optionFields[i] != null && optionFields[i] !== "") ||
    (imageFields[i] != null && imageFields[i] !== "");
  for (let i = 0; i < 8; i++) {
    const body = optionFields[i];
    const trap = trapFields[i];
    const imagePath = imageFields[i];
    if (!hasContent(i)) {
      // Trailing empty cells are valid when a question has fewer than 8 options.
      // Reject only if there's content AFTER an empty one (gap in middle).
      const laterNonEmpty = [1, 2, 3, 4, 5, 6, 7].some((d) => i + d < 8 && hasContent(i + d));
      if (laterNonEmpty) {
        throw new Error(
          `Row ${row.content_item_external_id}: option_${i} is empty but a later option is non-empty (gap in option sequence).`,
        );
      }
      break;
    }
    const trapParsed = trapClassificationSchema.safeParse(trap);
    if (!trapParsed.success) {
      throw new Error(
        `Row ${row.content_item_external_id}: trap_classification_${i} is missing or invalid (got '${trap}').`,
      );
    }
    const option: ContentOption = {
      index: i,
      body: body ?? "",
      trap_classification: trapParsed.data,
    };
    if (imagePath != null && imagePath !== "") option.image_path = imagePath;
    out.push(option);
  }
  return out;
}

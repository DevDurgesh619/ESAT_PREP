// CSV row → ItemCandidate (the canonical pre-DB shape consumed by the importer).
// Pure transformation; no DB calls. Validation that requires DB lookups
// (topic slugs, course IDs) lives in topic-resolver / validation.
import { trapClassificationSchema, splitCommaCell, type CsvRow } from "./csv-shape";
import type { ContentOption } from "@/db/schema/content";
import type { Module } from "@/db/enums";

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
  options: ContentOption[];
  correctOptionIndex: number;
  explanationFast: string | null;
  explanationFull: string | null;
  explanationTraps: string | null;
  targetSeconds: number;
};

export function rowToCandidate(row: CsvRow): ItemCandidate {
  const options = buildOptions(row);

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

    questionBody: row.question_body,
    options,
    correctOptionIndex: row.correct_option_index,
    explanationFast: row.explanation_fast ?? null,
    explanationFull: row.explanation_full ?? null,
    explanationTraps: row.explanation_traps ?? null,
    targetSeconds: row.default_target_seconds,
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
  for (let i = 0; i < 8; i++) {
    const body = optionFields[i];
    const trap = trapFields[i];
    if (body == null || body === "") {
      // Trailing empty cells are valid when a question has fewer than 8 options.
      // Reject only if there's a NON-empty option AFTER an empty one (gap in middle).
      const laterNonEmpty = optionFields.slice(i + 1).some((o) => o != null && o !== "");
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
    out.push({ index: i, body, trap_classification: trapParsed.data });
  }
  return out;
}

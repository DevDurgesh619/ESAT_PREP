// Zod schema for one CSV row of the bulk-import format.
// Column set is wider than spec §5.1 says: option_0..option_7 +
// trap_classification_0..trap_classification_7 (v2.1 spec correction widens
// option count from 4–5 to 4–8). Trailing empty option columns mean "this
// question has fewer options."
import { z } from "zod";
import {
  CONTENT_ITEM_STATUSES,
  DIFFICULTY_BANDS,
  ELIMINABILITY,
  ITEM_TYPES,
  MODULES,
  OVERLAP,
  REUSABILITY_RATINGS,
  RISK_LEVELS,
  TRAP_CLASSIFICATIONS,
  VALID_LICENSE_STATUSES,
  VALID_SOURCES,
} from "@/db/enums";

const trim = (s: unknown) => (typeof s === "string" ? s.trim() : s);
const optionalStr = z.preprocess(
  (v) => {
    const s = trim(v);
    return s === "" || s == null ? undefined : s;
  },
  z.string().optional(),
);
const intStr = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
  z.number().int(),
);

export const csvRowSchema = z.object({
  content_item_external_id: z.string().min(1),
  item_type: z.enum(ITEM_TYPES),
  module: z.enum(MODULES),
  primary_topic_slug: z.string().min(1),
  // Comma-separated within a single cell. "" → []
  secondary_topic_slugs: z.string().optional().default(""),
  difficulty_band: z.enum(DIFFICULTY_BANDS),
  calculator_risk: z.enum(RISK_LEVELS),
  guess_eliminability: z.enum(ELIMINABILITY),
  jee_overlap: z.enum(OVERLAP),
  ib_overlap: z.enum(OVERLAP),
  a_level_overlap: z.enum(OVERLAP),
  course_relevance: z.string().optional().default(""),
  source: z.enum(VALID_SOURCES),
  source_year: z.preprocess(
    (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : null),
    z.number().int().nullable(),
  ),
  source_paper_ref: optionalStr,
  source_url: optionalStr,
  source_license_status: z.enum(VALID_LICENSE_STATUSES),
  reusability_rating: z.enum(REUSABILITY_RATINGS).optional(),
  default_target_seconds: intStr,
  question_body: z.string().min(1),
  // Stage UI.2: optional diagram filenames (relative to content/questions/images/).
  // Absent columns / empty cells → no image. Backward-compatible with text-only CSVs.
  question_image_path: optionalStr,
  option_0: optionalStr,
  option_1: optionalStr,
  option_2: optionalStr,
  option_3: optionalStr,
  option_4: optionalStr,
  option_5: optionalStr,
  option_6: optionalStr,
  option_7: optionalStr,
  option_0_image_path: optionalStr,
  option_1_image_path: optionalStr,
  option_2_image_path: optionalStr,
  option_3_image_path: optionalStr,
  option_4_image_path: optionalStr,
  option_5_image_path: optionalStr,
  option_6_image_path: optionalStr,
  option_7_image_path: optionalStr,
  correct_option_index: intStr,
  trap_classification_0: optionalStr,
  trap_classification_1: optionalStr,
  trap_classification_2: optionalStr,
  trap_classification_3: optionalStr,
  trap_classification_4: optionalStr,
  trap_classification_5: optionalStr,
  trap_classification_6: optionalStr,
  trap_classification_7: optionalStr,
  explanation_fast: optionalStr,
  explanation_full: optionalStr,
  explanation_traps: optionalStr,
});

export type CsvRow = z.infer<typeof csvRowSchema>;

// Helpers exposed for tests.
export function splitCommaCell(cell: string | undefined): string[] {
  if (!cell) return [];
  return cell
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// Cross-check that a trap_classification value is one of the known enum values
// (the CSV is hand-written, so we want a clear error rather than a SQL error).
export const trapClassificationSchema = z.enum(TRAP_CLASSIFICATIONS);

// Re-export status enum used by qa-flags / importer.
export const contentItemStatuses = CONTENT_ITEM_STATUSES;

// Decide whether a re-import row materially changes the version.
// Pure function. No DB.
import type { ContentItemVersion, ContentOption } from "@/db/schema/content";
import type { ItemCandidate } from "./candidate";

export const VERSIONED_FIELDS = [
  "questionBody",
  "questionImagePath",
  "optionsTableImagePath",
  "options",
  "correctOptionIndex",
  "explanationFast",
  "explanationFull",
  "explanationTraps",
  "targetSeconds",
] as const;

export type VersionDiffResult = "no-change" | "new-version";

export function diffVersioned(
  existing: ContentItemVersion,
  candidate: ItemCandidate,
): VersionDiffResult {
  if (existing.questionBody !== candidate.questionBody) return "new-version";
  if ((existing.questionImagePath ?? null) !== (candidate.questionImagePath ?? null)) return "new-version";
  if ((existing.optionsTableImagePath ?? null) !== (candidate.optionsTableImagePath ?? null)) return "new-version";
  if (existing.correctOptionIndex !== candidate.correctOptionIndex) return "new-version";
  if (existing.targetSeconds !== candidate.targetSeconds) return "new-version";
  if ((existing.explanationFast ?? null) !== (candidate.explanationFast ?? null)) return "new-version";
  if ((existing.explanationFull ?? null) !== (candidate.explanationFull ?? null)) return "new-version";
  if ((existing.explanationTraps ?? null) !== (candidate.explanationTraps ?? null)) return "new-version";
  if (!optionsEqual(existing.options, candidate.options)) return "new-version";
  return "no-change";
}

function optionsEqual(a: ContentOption[], b: ContentOption[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!;
    const y = b[i]!;
    if (x.index !== y.index) return false;
    if (x.body !== y.body) return false;
    if (x.trap_classification !== y.trap_classification) return false;
    if ((x.image_path ?? null) !== (y.image_path ?? null)) return false;
  }
  return true;
}

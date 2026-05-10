// Spec §5.1 + §5.2 invariants on an ItemCandidate post-shape-parse.
// Returns void on success, throws CandidateValidationError on failure.
import type { ItemCandidate } from "./candidate";
import { isCourseId } from "@/lib/ids";

export class CandidateValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CandidateValidationError";
  }
}

export type CandidateValidationDeps = {
  knownCourseIds: Set<string>; // composite course IDs from course_requirement
};

export function validateCandidate(
  c: ItemCandidate,
  deps: CandidateValidationDeps,
): void {
  // Options length: spec §5.1 says 4–5; v2.1 widening to 4–8 (logged in
  // 01_decisions_log.md) accommodates ENGAA's A–H option range.
  if (c.options.length < 4 || c.options.length > 8) {
    throw new CandidateValidationError(
      `${c.externalId}: options must have 4–8 entries (got ${c.options.length})`,
    );
  }

  // Exactly one option marked 'correct'.
  const correctIndices = c.options
    .map((o, i) => (o.trap_classification === "correct" ? i : -1))
    .filter((i) => i >= 0);
  if (correctIndices.length !== 1) {
    throw new CandidateValidationError(
      `${c.externalId}: exactly one option must have trap_classification='correct' (got ${correctIndices.length})`,
    );
  }
  const correctIndex = correctIndices[0]!;
  if (c.correctOptionIndex !== correctIndex) {
    throw new CandidateValidationError(
      `${c.externalId}: correct_option_index (${c.correctOptionIndex}) does not match the index of the option with trap_classification='correct' (${correctIndex})`,
    );
  }

  // Default target seconds in [30, 300] (spec §5.1).
  if (c.defaultTargetSeconds < 30 || c.defaultTargetSeconds > 300) {
    throw new CandidateValidationError(
      `${c.externalId}: default_target_seconds out of range [30, 300] (got ${c.defaultTargetSeconds})`,
    );
  }

  // course_relevance: empty OK; otherwise every entry must be a known composite course id.
  for (const cr of c.courseRelevance) {
    if (!isCourseId(cr)) {
      throw new CandidateValidationError(
        `${c.externalId}: course_relevance entry '${cr}' is not a valid composite course ID`,
      );
    }
    if (!deps.knownCourseIds.has(cr)) {
      throw new CandidateValidationError(
        `${c.externalId}: course_relevance entry '${cr}' is not present in course_requirement`,
      );
    }
  }
}

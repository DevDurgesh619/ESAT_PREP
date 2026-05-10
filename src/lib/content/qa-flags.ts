// Detect markers in question_body that signal a row needs human review before
// going active. Pure function — used by the importer to choose initial status.
//
// Rules confirmed against the ENGAA 2023 fixture:
// - "[DIAGRAM:" — diagram-dependent question; the textual placeholder describes
//   the figure and a human should verify against the source PDF.
// - "See source PDF" — transcription gap (stacked layout / extraction issue);
//   the body acknowledges incompleteness.
//
// Either marker → status='qa_pending'. Neither → status='active'.

export type QaFlags = {
  hasDiagram: boolean;
  hasSeeSourcePdf: boolean;
  needsHumanReview: boolean;
};

export function detectQaFlags(questionBody: string): QaFlags {
  const hasDiagram = questionBody.includes("[DIAGRAM:");
  const hasSeeSourcePdf = questionBody.includes("See source PDF");
  return { hasDiagram, hasSeeSourcePdf, needsHumanReview: hasDiagram || hasSeeSourcePdf };
}

export function initialStatusFromBody(
  questionBody: string,
): "active" | "qa_pending" {
  return detectQaFlags(questionBody).needsHumanReview ? "qa_pending" : "active";
}

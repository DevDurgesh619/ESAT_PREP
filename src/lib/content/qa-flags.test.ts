import { describe, it, expect } from "vitest";
import { detectQaFlags, initialStatusFromBody } from "./qa-flags";

describe("detectQaFlags", () => {
  it("flags [DIAGRAM:] only", () => {
    const r = detectQaFlags("Some prose [DIAGRAM: a circle with center O] more prose");
    expect(r).toEqual({ hasDiagram: true, hasSeeSourcePdf: false, needsHumanReview: true });
  });

  it("flags 'See source PDF' only", () => {
    const r = detectQaFlags("See source PDF for the integrand");
    expect(r).toEqual({ hasDiagram: false, hasSeeSourcePdf: true, needsHumanReview: true });
  });

  it("flags both when both markers present", () => {
    const r = detectQaFlags("[DIAGRAM: ...] See source PDF for the precise configuration");
    expect(r).toEqual({ hasDiagram: true, hasSeeSourcePdf: true, needsHumanReview: true });
  });

  it("does not flag a clean body", () => {
    const r = detectQaFlags("What is 2+2? (Arithmetic.)");
    expect(r).toEqual({ hasDiagram: false, hasSeeSourcePdf: false, needsHumanReview: false });
  });

  it("does not flag near-miss strings", () => {
    expect(detectQaFlags("DIAGRAM").needsHumanReview).toBe(false);
    expect(detectQaFlags("see SOURCE pdf").needsHumanReview).toBe(false); // case-sensitive
  });
});

describe("initialStatusFromBody", () => {
  it("returns 'qa_pending' when a marker is present", () => {
    expect(initialStatusFromBody("[DIAGRAM: x]")).toBe("qa_pending");
    expect(initialStatusFromBody("See source PDF")).toBe("qa_pending");
  });
  it("returns 'active' otherwise", () => {
    expect(initialStatusFromBody("clean body")).toBe("active");
  });
});

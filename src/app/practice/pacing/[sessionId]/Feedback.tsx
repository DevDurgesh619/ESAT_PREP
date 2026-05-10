"use client";
import { useTransition } from "react";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import { advance, type SubmitAttemptResult } from "./actions";

const CLASSIFICATION_LABEL: Record<string, string> = {
  correct_fast: "Correct, within target",
  correct_slow: "Correct, over target",
  wrong_fast: "Wrong, within target",
  wrong_slow: "Wrong, over target",
  wrong_strategic_abandon: "Wrong (you marked as guess) — strategic abandon",
  unanswered: "Unanswered",
};

export function Feedback({
  result,
  sessionId,
  questionIndex,
  totalQuestions,
}: {
  result: SubmitAttemptResult;
  sessionId: string;
  questionIndex: number;
  totalQuestions: number;
}) {
  const [pending, startTransition] = useTransition();
  const isLast = questionIndex + 1 >= totalQuestions;

  return (
    <div className="space-y-4" data-testid="feedback-panel">
      <div className="rounded border border-gray-300 bg-white p-4">
        <h3 className="font-medium">
          Result: <span data-testid="feedback-classification">{CLASSIFICATION_LABEL[result.outcomeClassification] ?? result.outcomeClassification}</span>
        </h3>
        <p className="mt-1 text-sm text-gray-700">
          Correct option: <strong>{String.fromCharCode(65 + result.correctOptionIndex)}</strong>
          {" · "}
          {result.wasWithinTarget ? "Within target time." : "Over target time."}
        </p>
      </div>

      {result.explanationFast && (
        <div className="rounded border border-gray-300 bg-white p-4">
          <h4 className="text-sm font-medium">Fast explanation (≤90s path)</h4>
          <div className="mt-1 text-sm">
            <MathMarkdown source={result.explanationFast} />
          </div>
        </div>
      )}

      {result.explanationFull && (
        <details className="rounded border border-gray-300 bg-white p-4 text-sm">
          <summary className="cursor-pointer font-medium">Full explanation</summary>
          <div className="mt-2">
            <MathMarkdown source={result.explanationFull} />
          </div>
        </details>
      )}

      {result.explanationTraps && (
        <details className="rounded border border-gray-300 bg-white p-4 text-sm">
          <summary className="cursor-pointer font-medium">Why the wrong options tempt</summary>
          <div className="mt-2">
            <MathMarkdown source={result.explanationTraps} />
          </div>
        </details>
      )}

      <div>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            startTransition(async () => {
              await advance(sessionId);
            });
          }}
          data-testid="continue-next"
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {pending ? "…" : isLast ? "See results" : "Continue"}
        </button>
      </div>
    </div>
  );
}

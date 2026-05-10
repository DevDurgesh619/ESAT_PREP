"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import type { SessionStateDoc } from "@/db/schema/sessions";
import type { ContentOption } from "@/db/schema/content";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import { submitDiagnosticAttempt } from "./actions";

type VersionInfo = {
  questionBody: string;
  options: ContentOption[];
  targetSeconds: number;
};

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

export function DiagnosticRunner({
  sessionId,
  initialState,
  versionsById,
}: {
  sessionId: string;
  initialState: SessionStateDoc;
  versionsById: Record<string, VersionInfo>;
}) {
  const [currentIndex, setCurrentIndex] = useState(initialState.current_question_index);
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const startRef = useRef<number>(Date.now());

  useEffect(() => {
    startRef.current = Date.now();
    setSelected(null);
  }, [currentIndex]);

  const total = initialState.total_questions;
  const q = initialState.questions[currentIndex];
  if (!q) return null;
  const v = versionsById[q.content_item_version_id];

  const submit = (selectedOptionIndex: number | null) => {
    const elapsed = Math.floor((Date.now() - startRef.current) / 1000);
    startTransition(async () => {
      const r = await submitDiagnosticAttempt({
        sessionId,
        questionIndex: currentIndex,
        selectedOptionIndex,
        timeSpentSeconds: elapsed,
      });
      if (!r.done && r.nextIndex !== null) {
        setCurrentIndex(r.nextIndex);
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="text-sm">
        Question <strong data-testid="diagnostic-current-index">{currentIndex + 1}</strong>{" "}
        of {total}
      </div>

      <article className="rounded border border-gray-300 bg-white p-4">
        {v ? (
          <MathMarkdown source={v.questionBody} />
        ) : (
          <p className="text-sm text-gray-500">Loading question…</p>
        )}
        <ul className="mt-4 space-y-2">
          {(v?.options ?? []).map((opt, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => setSelected(idx)}
                disabled={pending}
                className={`w-full rounded border px-3 py-2 text-left text-sm ${
                  selected === idx ? "border-blue-600 bg-blue-50" : "border-gray-300 bg-white"
                }`}
                data-testid={`diag-option-${idx}`}
              >
                <span className="mr-2 font-semibold">{OPTION_LETTERS[idx]}.</span>
                <MathMarkdown source={opt.body} />
              </button>
            </li>
          ))}
        </ul>
      </article>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => submit(null)}
          disabled={pending}
          className="rounded border border-gray-300 px-3 py-1.5 text-sm"
          data-testid="diag-skip"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={() => submit(selected)}
          disabled={pending || selected === null}
          className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
          data-testid="diag-next"
        >
          {currentIndex === total - 1 ? "Finish" : "Next →"}
        </button>
      </div>
    </div>
  );
}

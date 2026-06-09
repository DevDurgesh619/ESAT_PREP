"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import type { SessionStateDoc } from "@/db/schema/sessions";
import type { ContentOption } from "@/db/schema/content";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import { submitDiagnosticAttempt } from "./actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { QuestionImage } from "@/components/question-image";
import { ErrorState } from "@/components/error-state";
import { cn } from "@/lib/utils";

// Next.js throws control-flow errors (redirect, notFound) with a `digest`
// string starting with "NEXT_". Those must rethrow so the router handles
// them — they are not user-visible failures.
function isNextControlFlow(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const digest = (err as { digest?: string }).digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

type VersionInfo = {
  questionBody: string;
  questionImagePath: string | null;
  optionsTableImagePath: string | null;
  options: ContentOption[];
  targetSeconds: number;
};

const CONTENT_IMAGE_PREFIX = "/api/content-image/";
function stripContentImagePrefix(url: string): string {
  return url.startsWith(CONTENT_IMAGE_PREFIX)
    ? url.slice(CONTENT_IMAGE_PREFIX.length)
    : url;
}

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
  const [submitError, setSubmitError] = useState<string | null>(null);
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
      try {
        setSubmitError(null);
        const r = await submitDiagnosticAttempt({
          sessionId,
          questionIndex: currentIndex,
          selectedOptionIndex,
          timeSpentSeconds: elapsed,
        });
        if (!r.done && r.nextIndex !== null) {
          setCurrentIndex(r.nextIndex);
        }
      } catch (err) {
        // Let Next.js redirect/notFound bubble up — they aren't failures.
        if (isNextControlFlow(err)) throw err;
        // eslint-disable-next-line no-console
        console.error("[diagnostic] submit failed", err);
        setSubmitError(err instanceof Error ? err.message : String(err));
      }
    });
  };

  const retry = () => submit(selected);

  const isLast = currentIndex === total - 1;
  const progressPct = ((currentIndex + 1) / total) * 100;

  return (
    <div className="space-y-5">
      {/* Progress bar + index */}
      <div>
        <div className="flex items-baseline justify-between text-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
              Diagnostic
            </p>
            <p className="text-text">
              Question{" "}
              <span
                data-testid="diagnostic-current-index"
                className="font-semibold tabular-nums"
              >
                {currentIndex + 1}
              </span>{" "}
              of <span className="tabular-nums">{total}</span>
            </p>
          </div>
        </div>
        <div
          className="mt-2 h-1 w-full overflow-hidden rounded-full bg-surface-muted"
          role="progressbar"
          aria-valuenow={currentIndex + 1}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-label={`Question ${currentIndex + 1} of ${total}`}
        >
          <div
            className="h-full bg-brand-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {submitError ? (
        <ErrorState
          title="We couldn't move to the next question"
          body={
            <span>
              The server returned:{" "}
              <code className="rounded bg-surface-muted px-1 py-0.5 text-xs">
                {submitError}
              </code>
              . Try again, or refresh the page.
            </span>
          }
          action={
            <Button size="sm" onClick={retry} disabled={pending}>
              {pending ? "Retrying…" : "Retry"}
            </Button>
          }
        />
      ) : null}

      <Card className="gap-0">
        <article className="px-4 py-5 sm:px-6 sm:py-6">
          {v ? (
            <>
              <div className="text-sm leading-relaxed text-text">
                <MathMarkdown source={v.questionBody} />
                {v.questionImagePath ? (
                  <QuestionImage path={v.questionImagePath} context="question" />
                ) : null}
              </div>
              {v.optionsTableImagePath ? (
                <div data-testid="options-table-image" className="mt-4">
                  <p className="mb-1 text-xs font-medium uppercase tracking-wide text-text-subtle">
                    Options
                  </p>
                  <QuestionImage
                    path={stripContentImagePrefix(v.optionsTableImagePath)}
                    context="options table"
                  />
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-text-subtle">Loading question…</p>
          )}
          <ol className="mt-5 space-y-2">
            {(v?.options ?? []).map((opt, idx) => {
              const isSelected = selected === idx;
              return (
                <li key={idx}>
                  <button
                    type="button"
                    onClick={() => setSelected(idx)}
                    disabled={pending}
                    data-testid={`diag-option-${idx}`}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-md border bg-surface px-3 py-3 text-left text-sm transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50",
                      isSelected
                        ? "border-brand-500 bg-brand-500/10 ring-1 ring-brand-500"
                        : "border-border hover:border-border-strong",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        isSelected
                          ? "bg-brand-500 text-background"
                          : "bg-surface-muted text-text-muted",
                      )}
                    >
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="flex-1 text-text">
                      <MathMarkdown source={opt.body} interactiveImages={false} />
                      {opt.image_path ? (
                        <QuestionImage
                          path={opt.image_path}
                          context={`option ${OPTION_LETTERS[idx]}`}
                          interactive={false}
                        />
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </article>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => submit(null)}
          disabled={pending}
          data-testid="diag-skip"
        >
          Skip
        </Button>
        <div className="ml-auto" />
        <Button
          type="button"
          onClick={() => submit(selected)}
          disabled={pending || selected === null}
          data-testid="diag-next"
        >
          {isLast ? "Finish" : "Next"}
          {!isLast ? <ArrowRight /> : null}
        </Button>
      </div>
    </div>
  );
}

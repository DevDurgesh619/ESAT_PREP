"use client";
import { useEffect, useRef, useState } from "react";
import { Clock, X } from "lucide-react";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import {
  recordQuestionViewed,
  submitAttempt,
  type SubmitAttemptResult,
} from "./actions";
import { Feedback } from "./Feedback";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { QuestionImage } from "@/components/question-image";
import { MODULE_LABELS } from "@/components/modules";
import { cn } from "@/lib/utils";
import type { Module } from "@/db/enums";

type RunnerOption = { index: number; body: string; image_path?: string | null };

type Props = {
  sessionId: string;
  questionIndex: number;
  totalQuestions: number;
  module: string;
  targetSeconds: number;
  hardStopGraceSeconds: number;
  questionBody: string;
  questionImagePath?: string | null;
  optionsTableImagePath?: string | null;
  options: RunnerOption[];
};

const CONTENT_IMAGE_PREFIX = "/api/content-image/";
function stripContentImagePrefix(url: string): string {
  return url.startsWith(CONTENT_IMAGE_PREFIX)
    ? url.slice(CONTENT_IMAGE_PREFIX.length)
    : url;
}

type Phase = "answering" | "confidence" | "submitting" | "feedback";

type Intent = "answered" | "skipped" | "time_expired";

export function PacingRunner(props: Props) {
  const [elapsed, setElapsed] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [eliminated, setEliminated] = useState<number[]>([]);
  const [markedGuess, setMarkedGuess] = useState(false);
  const [phase, setPhase] = useState<Phase>("answering");
  const [result, setResult] = useState<SubmitAttemptResult | null>(null);
  const startedAtRef = useRef<number>(Date.now());
  const submittedRef = useRef(false);
  const hardStopAt = props.targetSeconds + props.hardStopGraceSeconds;

  useEffect(() => {
    void recordQuestionViewed(props.sessionId, props.questionIndex);
    startedAtRef.current = Date.now();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.sessionId, props.questionIndex]);

  useEffect(() => {
    if (phase !== "answering") return;
    const id = setInterval(() => {
      const e = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setElapsed(e);
      if (e >= hardStopAt && !submittedRef.current) {
        submittedRef.current = true;
        void doSubmit({
          intent: "time_expired",
          spentSeconds: e,
          confidence: null,
        });
      }
    }, 250);
    return () => clearInterval(id);
  }, [phase, hardStopAt]);

  function toggleEliminate(idx: number) {
    setEliminated((prev) =>
      prev.includes(idx) ? prev.filter((p) => p !== idx) : [...prev, idx],
    );
  }

  function commitAnswer() {
    if (phase !== "answering" || selectedIndex == null || submittedRef.current) return;
    setPhase("confidence");
  }

  function leaveBlank() {
    if (phase !== "answering" || submittedRef.current) return;
    submittedRef.current = true;
    void doSubmit({ intent: "skipped", spentSeconds: elapsed, confidence: null });
  }

  async function doSubmit(args: {
    intent: Intent;
    spentSeconds: number;
    confidence: "sure" | "partial_elimination" | "guess" | null;
  }) {
    setPhase("submitting");
    const r = await submitAttempt(props.sessionId, {
      questionIndex: props.questionIndex,
      selectedOptionIndex: selectedIndex,
      intent: args.intent,
      timeSpentSeconds: args.spentSeconds,
      wasMarkedGuess: markedGuess,
      eliminatedOptionIndices: eliminated,
      answerConfidence: args.confidence,
    });
    setResult(r);
    setPhase("feedback");
  }

  if (phase === "feedback" && result) {
    return (
      <Feedback
        result={result}
        sessionId={props.sessionId}
        questionIndex={props.questionIndex}
        totalQuestions={props.totalQuestions}
      />
    );
  }

  if (phase === "confidence" || phase === "submitting") {
    return (
      <Card data-testid="confidence-panel" className="gap-0">
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          <p className="text-sm text-text-muted">
            Answer locked. How confident were you?
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(["sure", "partial_elimination", "guess"] as const).map((c) => (
              <Button
                key={c}
                type="button"
                variant="outline"
                disabled={phase === "submitting"}
                onClick={() =>
                  void doSubmit({
                    intent: "answered",
                    spentSeconds: elapsed,
                    confidence: c,
                  })
                }
                data-testid={`confidence-${c}`}
              >
                {c === "sure"
                  ? "I knew it"
                  : c === "partial_elimination"
                    ? "I narrowed it down"
                    : "I guessed"}
              </Button>
            ))}
            <Button
              type="button"
              variant="ghost"
              disabled={phase === "submitting"}
              onClick={() =>
                void doSubmit({
                  intent: "answered",
                  spentSeconds: elapsed,
                  confidence: null,
                })
              }
              data-testid="confidence-skip"
            >
              Skip
            </Button>
          </div>
          {markedGuess ? (
            <p className="mt-3 text-xs text-text-subtle">
              You marked this as a guess. Confidence is still your call.
            </p>
          ) : null}
        </div>
      </Card>
    );
  }

  const overdue = elapsed > props.targetSeconds;
  const moduleName =
    MODULE_LABELS[props.module as Module] ?? props.module;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
            Practice · {moduleName}
          </p>
          <p className="text-sm font-medium text-text">
            Question <span className="tabular-nums">{props.questionIndex + 1}</span> of{" "}
            <span className="tabular-nums">{props.totalQuestions}</span>
          </p>
        </div>
        <div
          data-testid="timer"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold tabular-nums shadow-xs transition-colors",
            overdue
              ? "border-error-border bg-error-soft text-error"
              : "border-border bg-surface text-text",
          )}
        >
          <Clock className="size-4" aria-hidden="true" />
          <span>
            {elapsed}s
            <span className="ml-1 font-normal text-text-subtle">
              / {props.targetSeconds}s
            </span>
          </span>
        </div>
      </div>

      <Card className="gap-0">
        <article className="px-4 py-5 text-sm leading-relaxed text-text sm:px-6 sm:py-6">
          <MathMarkdown source={props.questionBody} />
          {props.questionImagePath ? (
            <QuestionImage path={props.questionImagePath} context="question" />
          ) : null}
          {props.optionsTableImagePath ? (
            <div data-testid="options-table-image" className="mt-4">
              <p className="mb-1 text-xs font-medium uppercase tracking-wide text-text-subtle">
                Options
              </p>
              <QuestionImage
                path={stripContentImagePrefix(props.optionsTableImagePath)}
                context="options table"
              />
            </div>
          ) : null}
        </article>
      </Card>

      <ol className="space-y-2">
        {props.options.map((o) => {
          const isSelected = selectedIndex === o.index;
          const isEliminated = eliminated.includes(o.index);
          return (
            <li key={o.index}>
              <div
                data-testid={`option-${o.index}`}
                className={cn(
                  "flex items-start gap-3 rounded-md border bg-surface px-3 py-3 transition-colors",
                  isSelected
                    ? "border-brand-500 bg-brand-500/10 ring-1 ring-brand-500"
                    : "border-border hover:border-border-strong",
                  isEliminated && "opacity-50 line-through",
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelectedIndex(o.index)}
                  data-testid={`option-select-${o.index}`}
                  className="flex flex-1 items-start gap-2.5 text-left focus-visible:outline-none"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                      isSelected
                        ? "bg-brand-500 text-background"
                        : "bg-surface-muted text-text-muted",
                    )}
                  >
                    {String.fromCharCode(65 + o.index)}
                  </span>
                  <span className="flex-1 text-sm text-text">
                    <MathMarkdown
                      source={o.body}
                      className="inline"
                      interactiveImages={false}
                    />
                    {o.image_path ? (
                      <QuestionImage
                        path={o.image_path}
                        context={`option ${String.fromCharCode(65 + o.index)}`}
                        interactive={false}
                      />
                    ) : null}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleEliminate(o.index)}
                  data-testid={`option-eliminate-${o.index}`}
                  title="Eliminate this option"
                  aria-label="Eliminate this option"
                  className="rounded-md border border-border bg-surface p-1.5 text-text-subtle transition-colors hover:border-border-strong hover:text-text focus-visible:outline-none"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={commitAnswer}
          disabled={selectedIndex == null}
          data-testid="commit-answer"
        >
          Submit answer
        </Button>
        {selectedIndex != null ? (
          <div className="flex items-center gap-2">
            <Checkbox
              id="mark-guess"
              checked={markedGuess}
              onCheckedChange={(v) => setMarkedGuess(v === true)}
              data-testid="mark-guess"
            />
            <Label htmlFor="mark-guess" className="cursor-pointer text-xs text-text-muted">
              Mark as guess
            </Label>
          </div>
        ) : null}
        <button
          type="button"
          onClick={leaveBlank}
          data-testid="leave-blank"
          className="ml-auto text-xs text-text-subtle underline-offset-2 hover:underline focus-visible:outline-none"
        >
          Leave blank
        </button>
      </div>
    </div>
  );
}

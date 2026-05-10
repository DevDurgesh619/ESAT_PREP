"use client";
import { useEffect, useRef, useState } from "react";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import {
  recordQuestionViewed,
  submitAttempt,
  type SubmitAttemptResult,
} from "./actions";
import { Feedback } from "./Feedback";

type RunnerOption = { index: number; body: string };

type Props = {
  sessionId: string;
  questionIndex: number;
  totalQuestions: number;
  module: string;
  targetSeconds: number;
  hardStopGraceSeconds: number;
  questionBody: string;
  options: RunnerOption[];
};

type Phase =
  | "answering"
  | "confidence"      // user has locked an answer; choose confidence
  | "submitting"      // server action in flight
  | "feedback";       // Feedback panel showing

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

  // Fire question_viewed once.
  useEffect(() => {
    void recordQuestionViewed(props.sessionId, props.questionIndex);
    startedAtRef.current = Date.now();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.sessionId, props.questionIndex]);

  // Timer tick.
  useEffect(() => {
    if (phase !== "answering") return;
    const id = setInterval(() => {
      const e = Math.floor((Date.now() - startedAtRef.current) / 1000);
      setElapsed(e);
      if (e >= hardStopAt && !submittedRef.current) {
        submittedRef.current = true;
        // Auto-submit with intent='time_expired'. The server's classifyOutcome
        // maps time_expired → 'unanswered' even if a selection was made.
        void doSubmit({ intent: "time_expired", spentSeconds: e, confidence: null });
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
      <div data-testid="confidence-panel" className="space-y-4">
        <p className="text-sm text-gray-600">
          Answer locked. How confident were you?
        </p>
        <div className="flex flex-wrap gap-2">
          {(["sure", "partial_elimination", "guess"] as const).map((c) => (
            <button
              key={c}
              disabled={phase === "submitting"}
              onClick={() => {
                void doSubmit({ intent: "answered", spentSeconds: elapsed, confidence: c });
              }}
              data-testid={`confidence-${c}`}
              className="rounded border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-50"
            >
              {c === "sure" ? "I knew it" : c === "partial_elimination" ? "I narrowed it down" : "I guessed"}
            </button>
          ))}
          <button
            disabled={phase === "submitting"}
            onClick={() => {
              void doSubmit({ intent: "answered", spentSeconds: elapsed, confidence: null });
            }}
            data-testid="confidence-skip"
            className="rounded border border-gray-300 bg-white px-3 py-2 text-sm text-gray-600 disabled:opacity-50"
          >
            Skip
          </button>
        </div>
        {/* Acknowledge but don't auto-fill: the guess toggle and confidence
            are independent signals (see plan §4.7). */}
        {markedGuess && (
          <p className="text-xs text-gray-500">
            You marked this as a guess. Confidence is still your call.
          </p>
        )}
      </div>
    );
  }

  const overdue = elapsed > props.targetSeconds;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-600">
          Question {props.questionIndex + 1} of {props.totalQuestions} · {props.module}
        </span>
        <span
          data-testid="timer"
          className={overdue ? "font-mono text-red-600" : "font-mono text-gray-700"}
        >
          {elapsed}s / target {props.targetSeconds}s
        </span>
      </div>

      <article className="rounded border border-gray-300 bg-white p-4">
        <MathMarkdown source={props.questionBody} />
      </article>

      <ol className="space-y-2">
        {props.options.map((o) => {
          const isSelected = selectedIndex === o.index;
          const isEliminated = eliminated.includes(o.index);
          return (
            <li key={o.index}>
              <div
                className={`flex items-start gap-3 rounded border p-3 ${
                  isSelected ? "border-black bg-gray-100" : "border-gray-300 bg-white"
                } ${isEliminated ? "opacity-50 line-through" : ""}`}
                data-testid={`option-${o.index}`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedIndex(o.index)}
                  data-testid={`option-select-${o.index}`}
                  className="flex-1 text-left"
                >
                  <strong className="mr-2">{String.fromCharCode(65 + o.index)}.</strong>
                  <MathMarkdown source={o.body} className="inline" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleEliminate(o.index)}
                  data-testid={`option-eliminate-${o.index}`}
                  title="Eliminate this option"
                  className="rounded border border-gray-200 px-2 py-1 text-xs text-gray-500 hover:text-gray-900"
                >
                  ✗
                </button>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={commitAnswer}
          disabled={selectedIndex == null}
          data-testid="commit-answer"
          className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          Submit answer
        </button>
        {selectedIndex != null && (
          <label className="flex items-center gap-2 text-xs text-gray-600">
            <input
              type="checkbox"
              checked={markedGuess}
              onChange={(e) => setMarkedGuess(e.target.checked)}
              data-testid="mark-guess"
            />
            Mark as guess
          </label>
        )}
        <button
          type="button"
          onClick={leaveBlank}
          data-testid="leave-blank"
          className="ml-auto text-xs text-gray-500 underline"
        >
          Leave blank
        </button>
      </div>
    </div>
  );
}

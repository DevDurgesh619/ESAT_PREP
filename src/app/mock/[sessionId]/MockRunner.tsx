"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import type { SessionStateDoc } from "@/db/schema/sessions";
import type { ContentOption } from "@/db/schema/content";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import { firstBlankIndex } from "@/lib/mock/forced-answer";
import { transitionAction, submitMockAction } from "./actions";
import { BlankConfirmation } from "./BlankConfirmation";

type VersionInfo = {
  questionBody: string;
  options: ContentOption[];
  targetSeconds: number;
};

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function MockRunner({
  sessionId,
  initialState,
  versionsById,
}: {
  sessionId: string;
  initialState: SessionStateDoc;
  versionsById: Record<string, VersionInfo>;
}) {
  const [state, setState] = useState<SessionStateDoc>(initialState);
  const [tickRemaining, setTickRemaining] = useState<number>(
    initialState.time_remaining_seconds,
  );
  const [pending, startTransition] = useTransition();
  const [showBlankModal, setShowBlankModal] = useState(false);
  const [blankCount, setBlankCount] = useState(0);

  // Tick: client-side decrement from server-returned remaining. Server is
  // canonical; this is only display smoothing between transition responses.
  useEffect(() => {
    setTickRemaining(state.time_remaining_seconds);
  }, [state.time_remaining_seconds]);
  useEffect(() => {
    const id = setInterval(() => setTickRemaining((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);

  const cur = state.current_question_index;
  const q = state.questions[cur]!;
  const v = versionsById[q.content_item_version_id];

  const dispatch = (
    transition: Parameters<typeof transitionAction>[1],
  ): void => {
    startTransition(async () => {
      const r = await transitionAction(sessionId, transition);
      if (r.status === "expired") {
        window.location.href = `/mock/results/${sessionId}`;
        return;
      }
      setState(r.state);
    });
  };

  const onSelect = (idx: number) => {
    if (q.eliminated_option_indices.includes(idx)) return;
    if (q.selected_option_index === null) {
      dispatch({ type: "select", questionIndex: cur, optionIndex: idx });
    } else if (q.selected_option_index !== idx) {
      dispatch({ type: "change", questionIndex: cur, optionIndex: idx });
    }
  };

  const onEliminate = (idx: number) => {
    dispatch({
      type: "eliminate",
      questionIndex: cur,
      optionIndex: idx,
      undo: q.eliminated_option_indices.includes(idx),
    });
  };

  const onFlag = () =>
    dispatch({ type: "flag", questionIndex: cur, flagged: !q.flagged });

  const onNavigate = (toIndex: number, reason: "next" | "previous" | "jump") => {
    if (toIndex < 0 || toIndex >= state.total_questions) return;
    dispatch({ type: "navigate", toIndex, reason });
  };

  const onSubmit = (confirmed: boolean) => {
    startTransition(async () => {
      const r = await submitMockAction(sessionId, confirmed);
      if (r.status === "needs_blank_confirmation") {
        setBlankCount(r.blankCount);
        setShowBlankModal(true);
      }
      // submitted/expired → submitMockAction redirects; nothing to do here.
    });
  };

  const tileStateFor = (i: number) => {
    const qq = state.questions[i]!;
    if (i === cur) return "current";
    if (qq.flagged) return "flagged";
    if (qq.selected_option_index !== null) return "answered";
    return "blank";
  };

  const lowTime = tickRemaining < 5 * 60;

  const tilesAria = useMemo(
    () =>
      `Question palette: ${state.questions.length} questions, ${state.questions.filter((qq) => qq.selected_option_index !== null).length} answered.`,
    [state.questions],
  );

  return (
    <div className="grid grid-cols-[12rem_1fr] gap-6">
      {/* Sidebar: question tiles */}
      <aside aria-label={tilesAria} data-testid="mock-sidebar" className="h-fit rounded border border-gray-300 bg-white p-3">
        <div className="text-sm font-medium">
          {state.questions.length} questions
        </div>
        <div className="mt-2 grid grid-cols-5 gap-1">
          {state.questions.map((_, i) => {
            const s = tileStateFor(i);
            const cls =
              s === "current"
                ? "bg-blue-600 text-white"
                : s === "flagged"
                  ? "bg-amber-200 text-black border border-amber-400"
                  : s === "answered"
                    ? "bg-green-100 text-black"
                    : "bg-white text-gray-700 border border-gray-200";
            return (
              <button
                key={i}
                type="button"
                onClick={() => onNavigate(i, "jump")}
                className={`rounded text-xs px-1.5 py-1 ${cls}`}
                data-testid={`tile-${i}`}
                data-state={s}
                disabled={pending}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main: timer, question, options, controls */}
      <main className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm">
            Question <strong data-testid="mock-current-index">{cur + 1}</strong> of{" "}
            {state.total_questions}
          </div>
          <div
            data-testid="mock-timer"
            className={`text-sm font-mono ${lowTime ? "text-red-700" : "text-gray-700"}`}
          >
            {formatTime(tickRemaining)}
          </div>
        </div>

        <article className="rounded border border-gray-300 bg-white p-4">
          {v ? (
            <MathMarkdown source={v.questionBody} />
          ) : (
            <p className="text-sm text-gray-500">Loading question…</p>
          )}
          <ul className="mt-4 space-y-2">
            {(v?.options ?? []).map((opt, idx) => {
              const isEliminated = q.eliminated_option_indices.includes(idx);
              const isSelected = q.selected_option_index === idx;
              return (
                <li key={idx} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onSelect(idx)}
                    disabled={pending || isEliminated}
                    className={`flex-1 rounded border px-3 py-2 text-left text-sm ${
                      isSelected
                        ? "border-blue-600 bg-blue-50"
                        : "border-gray-300 bg-white"
                    } ${isEliminated ? "line-through opacity-60" : ""}`}
                    data-testid={`option-select-${idx}`}
                  >
                    <span className="mr-2 font-semibold">{OPTION_LETTERS[idx]}.</span>
                    <MathMarkdown source={opt.body} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEliminate(idx)}
                    disabled={pending}
                    className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700"
                    title="Eliminate this option"
                    data-testid={`option-eliminate-${idx}`}
                  >
                    {isEliminated ? "Restore" : "✗"}
                  </button>
                </li>
              );
            })}
          </ul>
        </article>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate(cur - 1, "previous")}
            disabled={pending || cur === 0}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-50"
            data-testid="nav-previous"
          >
            ← Previous
          </button>
          <button
            type="button"
            onClick={() => onNavigate(cur + 1, "next")}
            disabled={pending || cur === state.total_questions - 1}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-50"
            data-testid="nav-next"
          >
            Next →
          </button>
          <button
            type="button"
            onClick={onFlag}
            disabled={pending}
            className={`rounded px-3 py-1.5 text-sm border ${
              q.flagged
                ? "border-amber-400 bg-amber-100"
                : "border-gray-300 bg-white"
            }`}
            data-testid="flag-toggle"
          >
            {q.flagged ? "Unflag" : "Flag"}
          </button>
          <div className="ml-auto" />
          <button
            type="button"
            onClick={() => onSubmit(false)}
            disabled={pending}
            className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
            data-testid="mock-submit"
          >
            {pending ? "Working…" : "Submit mock"}
          </button>
        </div>
      </main>

      {showBlankModal && (
        <BlankConfirmation
          blankCount={blankCount}
          pending={pending}
          onJumpToFirstBlank={() => {
            setShowBlankModal(false);
            const idx = firstBlankIndex(state);
            if (idx !== null) onNavigate(idx, "jump");
          }}
          onSubmitAnyway={() => {
            setShowBlankModal(false);
            onSubmit(true);
          }}
        />
      )}
    </div>
  );
}

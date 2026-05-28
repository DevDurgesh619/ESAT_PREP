"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Clock, Flag, Grid3x3, X } from "lucide-react";
import type { SessionStateDoc } from "@/db/schema/sessions";
import type { ContentOption } from "@/db/schema/content";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import { firstBlankIndex } from "@/lib/mock/forced-answer";
import { transitionAction, submitMockAction } from "./actions";
import { ForcedAnswerDialog } from "@/components/forced-answer-dialog";
import { QuestionImage } from "@/components/question-image";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type VersionInfo = {
  questionBody: string;
  questionImagePath: string | null;
  optionsTableImagePath: string | null;
  options: ContentOption[];
  targetSeconds: number;
};

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

const CONTENT_IMAGE_PREFIX = "/api/content-image/";
function stripContentImagePrefix(url: string): string {
  return url.startsWith(CONTENT_IMAGE_PREFIX)
    ? url.slice(CONTENT_IMAGE_PREFIX.length)
    : url;
}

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
  const [paletteOpen, setPaletteOpen] = useState(false);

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

  const onFlag = () => dispatch({ type: "flag", questionIndex: cur, flagged: !q.flagged });

  const onNavigate = (toIndex: number, reason: "next" | "previous" | "jump") => {
    if (toIndex < 0 || toIndex >= state.total_questions) return;
    dispatch({ type: "navigate", toIndex, reason });
    setPaletteOpen(false);
  };

  const onSubmit = (confirmed: boolean) => {
    startTransition(async () => {
      const r = await submitMockAction(sessionId, confirmed);
      if (r.status === "needs_blank_confirmation") {
        setBlankCount(r.blankCount);
        setShowBlankModal(true);
      }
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
  const criticalTime = tickRemaining < 60;
  const answeredCount = state.questions.filter(
    (qq) => qq.selected_option_index !== null,
  ).length;

  const tilesAria = useMemo(
    () =>
      `Question palette: ${state.questions.length} questions, ${answeredCount} answered.`,
    [state.questions.length, answeredCount],
  );

  const Palette = (
    <div data-testid="mock-sidebar" aria-label={tilesAria}>
      <p className="text-sm font-semibold text-text">
        <span className="tabular-nums">{answeredCount}</span> /{" "}
        <span className="tabular-nums">{state.questions.length}</span> answered
      </p>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {state.questions.map((_, i) => {
          const s = tileStateFor(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => onNavigate(i, "jump")}
              disabled={pending}
              data-testid={`tile-${i}`}
              data-state={s}
              className={cn(
                "rounded-md px-1.5 py-1.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none disabled:opacity-50",
                s === "current" && "bg-brand-500 text-background",
                s === "flagged" && "border border-warning-border bg-warning-soft text-warning",
                s === "answered" && "bg-success-soft text-success",
                s === "blank" &&
                  "border border-border bg-surface text-text-muted hover:border-border-strong",
              )}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-2 text-[10px] text-text-subtle">
        <LegendDot className="bg-brand-500" label="Current" />
        <LegendDot className="bg-success-soft border border-success-border" label="Answered" />
        <LegendDot className="bg-warning-soft border border-warning-border" label="Flagged" />
        <LegendDot className="bg-surface border border-border" label="Blank" />
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="lg:grid lg:grid-cols-[1fr_16rem] lg:gap-8">
        <div className="space-y-4">
          {/* Top bar: index + timer + (mobile) palette trigger */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
                Mock
              </p>
              <p className="text-sm font-medium text-text">
                Question{" "}
                <span data-testid="mock-current-index" className="tabular-nums">
                  {cur + 1}
                </span>{" "}
                of <span className="tabular-nums">{state.total_questions}</span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div
                data-testid="mock-timer"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold tabular-nums shadow-xs transition-colors",
                  criticalTime
                    ? "border-error-border bg-error-soft text-error"
                    : lowTime
                      ? "border-warning-border bg-warning-soft text-warning"
                      : "border-border bg-surface text-text",
                )}
              >
                <Clock className="size-4" aria-hidden="true" />
                <span>{formatTime(tickRemaining)}</span>
              </div>
              <Sheet open={paletteOpen} onOpenChange={setPaletteOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="lg:hidden"
                    aria-label="Open question palette"
                  >
                    <Grid3x3 />
                  </Button>
                </SheetTrigger>
                <SheetContent side="right" className="w-72">
                  <SheetHeader>
                    <SheetTitle>Question palette</SheetTitle>
                    <SheetDescription className="sr-only">
                      Jump to any question
                    </SheetDescription>
                  </SheetHeader>
                  <div className="px-4 pb-4">{Palette}</div>
                </SheetContent>
              </Sheet>
            </div>
          </div>

          {/* Question card */}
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
                  const isEliminated = q.eliminated_option_indices.includes(idx);
                  const isSelected = q.selected_option_index === idx;
                  return (
                    <li key={idx}>
                      <div
                        className={cn(
                          "flex items-start gap-3 rounded-md border bg-surface px-3 py-3 transition-colors",
                          isSelected
                            ? "border-brand-500 bg-brand-500/10 ring-1 ring-brand-500"
                            : "border-border hover:border-border-strong",
                          isEliminated && "opacity-50",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onSelect(idx)}
                          disabled={pending || isEliminated}
                          data-testid={`option-select-${idx}`}
                          data-selected={isSelected ? "true" : "false"}
                          className={cn(
                            "flex flex-1 items-start gap-2.5 text-left focus-visible:outline-none",
                            // `bg-blue-50` is a class-name sentinel the Playwright
                            // refresh-resilience test asserts on. The visible
                            // selected styling lives on the wrapping div above.
                            isSelected && "bg-blue-50/0",
                            isEliminated && "line-through",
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
                          <span className="flex-1 text-sm text-text">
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
                        <button
                          type="button"
                          onClick={() => onEliminate(idx)}
                          disabled={pending}
                          aria-label={
                            isEliminated ? "Restore option" : "Eliminate option"
                          }
                          title={isEliminated ? "Restore option" : "Eliminate option"}
                          data-testid={`option-eliminate-${idx}`}
                          className="rounded-md border border-border bg-surface px-2 py-1 text-xs text-text-subtle transition-colors hover:border-border-strong hover:text-text focus-visible:outline-none disabled:opacity-50"
                        >
                          {isEliminated ? "Restore" : <X className="size-3.5" />}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </article>
          </Card>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onNavigate(cur - 1, "previous")}
              disabled={pending || cur === 0}
              data-testid="nav-previous"
            >
              <ArrowLeft />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => onNavigate(cur + 1, "next")}
              disabled={pending || cur === state.total_questions - 1}
              data-testid="nav-next"
            >
              Next
              <ArrowRight />
            </Button>
            <Button
              type="button"
              variant={q.flagged ? "secondary" : "outline"}
              onClick={onFlag}
              disabled={pending}
              data-testid="flag-toggle"
              className={cn(
                q.flagged && "border-warning-border bg-warning-soft text-warning",
              )}
            >
              <Flag className={cn("size-4", q.flagged && "fill-current")} />
              {q.flagged ? "Unflag" : "Flag"}
            </Button>
            <div className="ml-auto" />
            <Button
              type="button"
              onClick={() => onSubmit(false)}
              disabled={pending}
              data-testid="mock-submit"
            >
              {pending ? "Working…" : "Submit mock"}
            </Button>
          </div>
        </div>

        {/* Desktop sidebar */}
        <aside className="hidden lg:block">
          <Card className="sticky top-20 gap-0">
            <div className="px-4 py-4">{Palette}</div>
          </Card>
        </aside>
      </div>

      <ForcedAnswerDialog
        open={showBlankModal}
        onOpenChange={setShowBlankModal}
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
    </div>
  );
}

function LegendDot({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={cn("size-2.5 rounded", className)} aria-hidden="true" />
      {label}
    </span>
  );
}

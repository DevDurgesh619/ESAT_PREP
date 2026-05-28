import { Card } from "@/components/ui/card";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import { ClassificationBadge } from "@/components/classification-badge";
import { QuestionImage } from "@/components/question-image";
import { cn } from "@/lib/utils";
import type { SessionReviewAction } from "@/lib/sessions/load-session-review";

type QuestionCardProps = {
  action: SessionReviewAction;
  index: number;
};

export function QuestionCard({ action, index }: QuestionCardProps) {
  const correctIdx = action.correctOptionIndex;
  const selectedIdx = action.selectedOptionIndex;
  const hasExplanation =
    action.explanationFast || action.explanationFull || action.explanationTraps;

  return (
    <Card
      data-testid={`session-review-q-${index}`}
      data-classification={action.classification}
      className="gap-0 p-0"
    >
      <article className="px-4 py-4 sm:px-6 sm:py-5">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
              Question {index}
            </p>
            {action.topicName ? (
              <p className="mt-0.5 text-sm text-text-muted">{action.topicName}</p>
            ) : null}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <ClassificationBadge classification={action.classification} />
            <p className="text-xs tabular-nums text-text-muted">
              {action.timeSpentSeconds}s
              <span className="mx-1 text-text-subtle">/</span>
              {action.targetSeconds}s target
            </p>
          </div>
        </header>

        <MetaChips action={action} />

        <div className="mt-4 text-sm leading-relaxed text-text">
          <MathMarkdown source={action.questionBody} />
          {action.questionImagePath ? (
            <QuestionImage path={action.questionImagePath} context="question" />
          ) : null}
        </div>

        {action.optionsTableImagePath ? (
          <div data-testid="options-table-image" className="mt-4">
            <p className="mb-1 text-xs font-medium uppercase tracking-wide text-text-subtle">
              Options
            </p>
            <QuestionImage
              path={stripContentImagePrefix(action.optionsTableImagePath)}
              context="options table"
            />
          </div>
        ) : null}

        <ol className="mt-4 space-y-2 text-sm">
          {action.options.map((opt) => {
            const isCorrect = correctIdx === opt.index;
            const isSelected = selectedIdx === opt.index;
            return (
              <li
                key={opt.index}
                className={cn(
                  "flex items-start gap-2.5 rounded-md border px-3 py-2.5",
                  isCorrect && "border-success-border bg-success-soft",
                  isSelected && !isCorrect && "border-error-border bg-error-soft",
                  !isCorrect && !isSelected && "border-border bg-surface-muted",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                    isCorrect && "bg-success text-background",
                    isSelected && !isCorrect && "bg-error text-background",
                    !isCorrect && !isSelected && "bg-surface-muted text-text-muted",
                  )}
                >
                  {String.fromCharCode(65 + opt.index)}
                </span>
                <div className="flex-1">
                  <div className="inline-block align-top">
                    <MathMarkdown source={opt.body} />
                  </div>
                  {opt.image_path ? (
                    <QuestionImage
                      path={opt.image_path}
                      context={`option ${String.fromCharCode(65 + opt.index)}`}
                    />
                  ) : null}
                  {opt.trap_classification && opt.trap_classification !== "correct" ? (
                    <p
                      data-testid={`option-trap-${opt.index}`}
                      className="mt-1 text-xs text-text-subtle"
                    >
                      trap: {humanizeTrap(opt.trap_classification)}
                    </p>
                  ) : null}
                  {(isSelected || isCorrect) ? (
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      {isSelected ? (
                        <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-medium text-text-muted">
                          your answer
                        </span>
                      ) : null}
                      {isCorrect ? (
                        <span className="rounded-full bg-success-soft px-1.5 py-0.5 font-medium text-success">
                          correct
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>

        {hasExplanation ? (
          <Collapsible className="mt-4">
            <CollapsibleTrigger className="group inline-flex items-center gap-1 rounded-md text-sm font-medium text-brand-400 hover:underline focus-visible:outline-none">
              <span>Show explanation</span>
              <ChevronDown
                className="size-4 transition-transform group-data-[state=open]:rotate-180"
                aria-hidden="true"
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3 space-y-3 text-sm">
              {action.explanationFast ? (
                <ExplanationBlock label="Quick" body={action.explanationFast} />
              ) : null}
              {action.explanationFull ? (
                <ExplanationBlock label="Full" body={action.explanationFull} />
              ) : null}
              {action.explanationTraps ? (
                <ExplanationBlock label="Traps" body={action.explanationTraps} />
              ) : null}
            </CollapsibleContent>
          </Collapsible>
        ) : null}
      </article>
    </Card>
  );
}

// Stage H — small metadata chips above the question body. We only render a
// chip when the value is meaningful (not `unrated` / `na` / `none`-equivalent
// for fields where that just means "no signal"). The wording stays terse so
// the chips don't crowd the question itself.
function MetaChips({ action }: { action: SessionReviewAction }) {
  const chips: Array<{ key: string; label: string; tone?: "neutral" | "warn" }> = [];

  if (action.difficultyBand && action.difficultyBand !== "unrated") {
    chips.push({
      key: "diff",
      label: `Difficulty: ${action.difficultyBand}`,
      tone: action.difficultyBand === "hard" ? "warn" : "neutral",
    });
  }
  if (action.calculatorRisk && action.calculatorRisk !== "none") {
    chips.push({
      key: "calc",
      label: `Calculator: ${action.calculatorRisk}`,
      tone: action.calculatorRisk === "high" ? "warn" : "neutral",
    });
  }
  if (action.guessEliminability && action.guessEliminability !== "na") {
    chips.push({
      key: "elim",
      label: `Eliminable: ${action.guessEliminability}`,
    });
  }
  if (action.jeeOverlap && action.jeeOverlap !== "na") {
    chips.push({ key: "jee", label: `JEE: ${action.jeeOverlap}` });
  }
  if (action.ibOverlap && action.ibOverlap !== "na") {
    chips.push({ key: "ib", label: `IB: ${action.ibOverlap}` });
  }
  if (action.aLevelOverlap && action.aLevelOverlap !== "na") {
    chips.push({ key: "alvl", label: `A-level: ${action.aLevelOverlap}` });
  }

  if (chips.length === 0) return null;

  return (
    <div
      data-testid="question-meta-chips"
      className="mt-3 flex flex-wrap items-center gap-1.5"
    >
      {chips.map((c) => (
        <span
          key={c.key}
          className={cn(
            "rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums",
            c.tone === "warn"
              ? "border-warning-border bg-warning-soft text-warning"
              : "border-border bg-surface-muted text-text-muted",
          )}
        >
          {c.label}
        </span>
      ))}
    </div>
  );
}

// Trap classifications come from a tightly-scoped enum (see TRAP_CLASSIFICATIONS).
// Humanise the snake_case for the small per-option chip.
function humanizeTrap(t: string): string {
  return t.replace(/_/g, " ");
}

// Stage H — `optionsTableImagePath` stores a full `/api/content-image/...`
// URL, but `<QuestionImage>` re-builds the URL via `contentImageUrl(path)`.
// Strip the prefix so the path passed in matches that helper's expectation.
const CONTENT_IMAGE_PREFIX = "/api/content-image/";
function stripContentImagePrefix(url: string): string {
  return url.startsWith(CONTENT_IMAGE_PREFIX)
    ? url.slice(CONTENT_IMAGE_PREFIX.length)
    : url;
}

function ExplanationBlock({ label, body }: { label: string; body: string }) {
  return (
    <div className="rounded-md border border-border bg-surface-muted/60 px-3 py-2.5">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-text-subtle">
        {label}
      </p>
      <div className="text-sm text-text">
        <MathMarkdown source={body} />
      </div>
    </div>
  );
}

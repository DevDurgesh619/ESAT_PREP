"use client";
import { useTransition } from "react";
import { ArrowRight, CircleCheck, CircleX } from "lucide-react";
import { MathMarkdown } from "@/lib/markdown/MathMarkdown";
import { advance, type SubmitAttemptResult } from "./actions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ClassificationBadge } from "@/components/classification-badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { OutcomeClassification } from "@/db/enums";

function isCorrect(cls: OutcomeClassification): boolean {
  return cls === "correct_fast" || cls === "correct_slow";
}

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
  const correct = isCorrect(result.outcomeClassification as OutcomeClassification);

  return (
    <div className="space-y-4" data-testid="feedback-panel">
      <Card className="gap-0">
        <div className="flex items-start gap-3 px-4 py-4 sm:px-6 sm:py-5">
          <span
            aria-hidden="true"
            className={cn(
              "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full",
              correct ? "bg-success-soft text-success" : "bg-error-soft text-error",
            )}
          >
            {correct ? <CircleCheck className="size-5" /> : <CircleX className="size-5" />}
          </span>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-text">Result</h3>
              <span data-testid="feedback-classification">
                <ClassificationBadge
                  classification={result.outcomeClassification as OutcomeClassification}
                />
              </span>
            </div>
            <p className="mt-1.5 text-sm text-text-muted">
              Correct option:{" "}
              <span className="font-semibold text-text">
                {String.fromCharCode(65 + result.correctOptionIndex)}
              </span>
              {" · "}
              {result.wasWithinTarget ? "Within target time." : "Over target time."}
            </p>
          </div>
        </div>
      </Card>

      {result.explanationFast ? (
        <Card className="gap-0">
          <div className="px-4 py-4 sm:px-6 sm:py-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
              Fast explanation (≤90s path)
            </p>
            <div className="mt-2 text-sm text-text">
              <MathMarkdown source={result.explanationFast} />
            </div>
          </div>
        </Card>
      ) : null}

      {result.explanationFull ? (
        <Card className="gap-0">
          <div className="px-4 py-4 sm:px-6 sm:py-5">
            <Collapsible>
              <CollapsibleTrigger className="group inline-flex items-center gap-1.5 text-sm font-semibold text-text hover:underline focus-visible:outline-none">
                <ChevronDown
                  className="size-4 transition-transform group-data-[state=closed]:-rotate-90"
                  aria-hidden="true"
                />
                Full explanation
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3 text-sm text-text">
                <MathMarkdown source={result.explanationFull} />
              </CollapsibleContent>
            </Collapsible>
          </div>
        </Card>
      ) : null}

      {result.explanationTraps ? (
        <Card className="gap-0">
          <div className="px-4 py-4 sm:px-6 sm:py-5">
            <Collapsible>
              <CollapsibleTrigger className="group inline-flex items-center gap-1.5 text-sm font-semibold text-text hover:underline focus-visible:outline-none">
                <ChevronDown
                  className="size-4 transition-transform group-data-[state=closed]:-rotate-90"
                  aria-hidden="true"
                />
                Why the wrong options tempt
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-3 text-sm text-text">
                <MathMarkdown source={result.explanationTraps} />
              </CollapsibleContent>
            </Collapsible>
          </div>
        </Card>
      ) : null}

      <div>
        <Button
          type="button"
          disabled={pending}
          onClick={() => {
            startTransition(async () => {
              await advance(sessionId);
            });
          }}
          data-testid="continue-next"
        >
          {pending ? "…" : isLast ? "See results" : "Continue"}
          {!pending ? <ArrowRight /> : null}
        </Button>
      </div>
    </div>
  );
}

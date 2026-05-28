import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MODULE_LABELS } from "@/components/modules";
import type { DiagnosticResult } from "@/db/schema/diagnostic";

function relativeDays(submittedAt: Date): string {
  const daysAgo = Math.max(
    0,
    Math.floor((Date.now() - submittedAt.getTime()) / (24 * 60 * 60 * 1000)),
  );
  if (daysAgo === 0) return "today";
  return `${daysAgo} day${daysAgo === 1 ? "" : "s"} ago`;
}

export function DiagnosticBanner({
  sessionId,
  submittedAt,
  result,
}: {
  sessionId: string;
  submittedAt: Date;
  result: DiagnosticResult;
}) {
  const daysAgo = Math.max(
    0,
    Math.floor((Date.now() - submittedAt.getTime()) / (24 * 60 * 60 * 1000)),
  );
  const focus = result.recommended_focus_topics.slice(0, 3).join(", ");
  const flatCopy = result.single_or_flat_comparison_copy;
  const strongest = MODULE_LABELS[result.strongest_module as keyof typeof MODULE_LABELS]
    ?? result.strongest_module;
  const weakest = MODULE_LABELS[result.weakest_module as keyof typeof MODULE_LABELS]
    ?? result.weakest_module;

  return (
    <Card
      data-testid="diagnostic-banner"
      data-days-ago={daysAgo}
      className="gap-0 border-l-4 border-l-brand-500 bg-brand-500/[0.06]"
    >
      <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
        <div className="text-sm text-text">
          <p className="font-semibold text-text">
            Your diagnostic from {relativeDays(submittedAt)}.
          </p>
          <p className="mt-1 text-text-muted">
            {flatCopy ? (
              <span data-testid="diagnostic-banner-flat-copy">{flatCopy}</span>
            ) : (
              <>
                Strongest:{" "}
                <span
                  data-testid="diagnostic-banner-strongest"
                  className="font-medium text-text"
                >
                  {strongest}
                </span>
                . Weakest:{" "}
                <span
                  data-testid="diagnostic-banner-weakest"
                  className="font-medium text-text"
                >
                  {weakest}
                </span>
                .{focus ? <> Suggested focus: {focus}.</> : null}
              </>
            )}
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="sm:shrink-0">
          <Link
            href={`/diagnostic/results/${sessionId}`}
            data-testid="diagnostic-banner-link"
          >
            See full diagnostic
            <ArrowRight />
          </Link>
        </Button>
      </div>
    </Card>
  );
}

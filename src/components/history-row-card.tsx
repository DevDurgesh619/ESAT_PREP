import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { MODULE_LABELS } from "@/components/modules";
import type { HistoryRow } from "@/lib/sessions/load-history";

const CONTEXT_LABEL: Record<string, string> = {
  pacing_trainer: "Practice",
  mock: "Mock",
  diagnostic: "Diagnostic",
  drill: "Drill",
};

function formatRelative(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.round(diffMs / 60_000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr ago`;
  const diffDay = Math.round(diffHr / 24);
  if (diffDay < 14) return `${diffDay} day${diffDay === 1 ? "" : "s"} ago`;
  return date.toLocaleDateString();
}

type ClassificationCounts = {
  correct: number;
  wrong: number;
  abandoned: number;
  blanks: number;
};

function tally(counts: HistoryRow["byClassification"]): ClassificationCounts {
  return {
    correct: (counts.correct_fast ?? 0) + (counts.correct_slow ?? 0),
    wrong: (counts.wrong_fast ?? 0) + (counts.wrong_slow ?? 0),
    abandoned: counts.wrong_strategic_abandon ?? 0,
    blanks: counts.unanswered ?? 0,
  };
}

function MicroBar({ counts }: { counts: ClassificationCounts }) {
  const total = counts.correct + counts.wrong + counts.abandoned + counts.blanks;
  if (total === 0) return null;
  const seg = (n: number) => `${(n / total) * 100}%`;
  return (
    <div
      className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-muted"
      role="img"
      aria-label={`${counts.correct} correct, ${counts.wrong} wrong, ${counts.abandoned} marked guess, ${counts.blanks} blank`}
    >
      {counts.correct > 0 ? (
        <div style={{ width: seg(counts.correct) }} className="bg-success/80" />
      ) : null}
      {counts.wrong > 0 ? (
        <div style={{ width: seg(counts.wrong) }} className="bg-error/80" />
      ) : null}
      {counts.abandoned > 0 ? (
        <div style={{ width: seg(counts.abandoned) }} className="bg-warning/80" />
      ) : null}
      {counts.blanks > 0 ? (
        <div style={{ width: seg(counts.blanks) }} className="bg-border-strong" />
      ) : null}
    </div>
  );
}

export function HistoryRowCard({ row }: { row: HistoryRow }) {
  const ctx = CONTEXT_LABEL[row.context] ?? row.context;
  const moduleName = row.module ? (MODULE_LABELS[row.module] ?? row.module) : null;
  const when = row.completedAt ?? row.startedAt;
  const c = tally(row.byClassification);
  const total = c.correct + c.wrong + c.abandoned + c.blanks;

  return (
    <Link
      href={`/sessions/${row.id}`}
      data-testid={`history-row-${row.id}`}
      data-context={row.context}
      className={cn(
        "block focus-visible:outline-none",
        "transition-colors",
      )}
    >
      <Card className="gap-0 transition-colors hover:border-border-strong">
        <div className="flex flex-col gap-3 px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{ctx}</Badge>
              {moduleName ? (
                <span className="text-sm font-medium text-text">{moduleName}</span>
              ) : null}
              {row.sessionStatus === "expired" ? (
                <span className="rounded-full border border-warning-border bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
                  timed out
                </span>
              ) : null}
            </div>
            <time
              dateTime={when.toISOString()}
              title={when.toLocaleString()}
              className="text-xs text-text-muted"
            >
              {formatRelative(when)}
            </time>
          </div>

          {total > 0 ? <MicroBar counts={c} /> : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted">
            {row.rawScore !== null && row.context !== "diagnostic" ? (
              <span>
                <span className="font-medium text-text">Score</span>{" "}
                <span className="tabular-nums font-semibold text-text">
                  {row.rawScore}
                </span>
                {total > 0 ? (
                  <span className="text-text-subtle"> / {total}</span>
                ) : null}
              </span>
            ) : null}
            {total > 0 ? (
              <span className="tabular-nums">
                {c.correct} correct · {c.wrong + c.abandoned} wrong
                {c.blanks > 0 ? ` · ${c.blanks} blank` : ""}
              </span>
            ) : null}
          </div>
        </div>
      </Card>
    </Link>
  );
}

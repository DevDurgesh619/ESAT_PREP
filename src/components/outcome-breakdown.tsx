// Visible-by-default outcome classification breakdown (spec §6.4) shown on
// every results surface — diagnostic, mock, practice. The classification
// enum values stay verbatim; only the human labels live here.
import { Card } from "@/components/ui/card";

const CLASSIFICATION_LABEL: Record<string, string> = {
  correct_fast: "Correct, within target",
  correct_slow: "Correct, over target",
  wrong_fast: "Wrong, within target",
  wrong_slow: "Wrong, over target",
  wrong_strategic_abandon: "Wrong (marked guess) — strategic abandon",
  unanswered: "Unanswered",
};

const CLASS_ORDER = [
  "correct_fast",
  "correct_slow",
  "wrong_fast",
  "wrong_strategic_abandon",
  "wrong_slow",
  "unanswered",
];

const CLASS_TONE: Record<string, string> = {
  correct_fast: "text-success",
  correct_slow: "text-warning",
  wrong_fast: "text-warning",
  wrong_strategic_abandon: "text-text-muted",
  wrong_slow: "text-error",
  unanswered: "text-text-muted",
};

export function OutcomeBreakdown({
  counts,
  title = "Outcome breakdown",
}: {
  counts: Record<string, number>;
  title?: string;
}) {
  const total = CLASS_ORDER.reduce((s, k) => s + (counts[k] ?? 0), 0);

  return (
    <Card className="gap-0">
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <header className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-text">{title}</h3>
          {total > 0 ? (
            <p className="text-xs text-text-subtle">
              <span className="tabular-nums">{total}</span> attempt
              {total === 1 ? "" : "s"}
            </p>
          ) : null}
        </header>
        <ul className="mt-3 divide-y divide-border-default border-t border-border-default">
          {CLASS_ORDER.map((cls) => {
            const n = counts[cls] ?? 0;
            const pct = total > 0 ? Math.round((n / total) * 100) : 0;
            return (
              <li
                key={cls}
                data-testid={`results-${cls}`}
                className="flex items-center justify-between gap-3 py-2"
              >
                <span className="min-w-0 truncate text-sm text-text-muted">
                  {CLASSIFICATION_LABEL[cls] ?? cls}
                </span>
                <span
                  className={`shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums ${CLASS_TONE[cls] ?? "text-text"}`}
                >
                  {n}
                  {total > 0 ? (
                    <span className="ml-1 text-xs font-normal text-text-subtle">
                      ({pct}%)
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </Card>
  );
}

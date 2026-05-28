// Per-topic breakdown card for the diagnostic results page. Surfaces the
// weakest leaf-topics (lowest accuracy) so the student gets actionable
// per-topic guidance instead of the broad "weak module" stanza alone.
import type { DiagnosticTopicBreakdown } from "@/db/schema/diagnostic";
import { Card } from "@/components/ui/card";
import { MODULE_LABELS } from "@/components/modules";

const MAX_VISIBLE = 6;

function accuracyClass(accuracy: number, attempted: number): string {
  // Single-attempt rows are too noisy to colour as "weak"; render neutral.
  if (attempted < 2) return "text-text-muted";
  if (accuracy < 0.34) return "text-error";
  if (accuracy < 0.67) return "text-warning";
  return "text-success";
}

export function TopicBreakdownSection({
  breakdown,
}: {
  breakdown: DiagnosticTopicBreakdown[];
}) {
  // breakdown is already sorted ascending by accuracy (weakest first).
  const visible = breakdown.slice(0, MAX_VISIBLE);
  return (
    <section
      aria-labelledby="diag-topics-heading"
      className="mt-6"
      data-testid="diag-topic-breakdown"
    >
      <Card className="gap-0">
        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <header className="flex items-center justify-between gap-3">
            <div>
              <h2
                id="diag-topics-heading"
                className="text-base font-semibold text-text"
              >
                Focus topics
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                Specific topics in this diagnostic. Weakest first.
              </p>
            </div>
          </header>
          <ul className="mt-4 divide-y divide-border-default border-t border-border-default">
            {visible.map((t) => {
              const pct = Math.round(t.accuracy * 100);
              return (
                <li
                  key={t.topicId}
                  data-testid={`diag-topic-${t.slug}`}
                  className="flex items-start justify-between gap-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-text">
                      {t.name}
                    </p>
                    <p className="mt-0.5 text-xs text-text-muted">
                      <span className="uppercase tracking-wide">
                        {MODULE_LABELS[t.module as keyof typeof MODULE_LABELS] ?? t.module}
                      </span>
                      <span className="mx-1.5 text-text-subtle">·</span>
                      <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-text-subtle">
                        {t.slug}
                      </code>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={`text-sm font-semibold tabular-nums ${accuracyClass(
                        t.accuracy,
                        t.attempted,
                      )}`}
                    >
                      {t.correct}/{t.attempted}
                      <span className="ml-1 text-xs font-normal text-text-subtle">
                        ({pct}%)
                      </span>
                    </p>
                    {t.abandoned > 0 ? (
                      <p className="mt-0.5 text-[11px] text-text-subtle">
                        {t.abandoned} skipped
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
          {breakdown.length > MAX_VISIBLE ? (
            <p className="mt-3 text-xs text-text-subtle">
              Showing {MAX_VISIBLE} of {breakdown.length} topics.
            </p>
          ) : null}
        </div>
      </Card>
    </section>
  );
}

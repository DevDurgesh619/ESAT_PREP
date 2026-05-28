// Stage G.1 — renders the LLM-backed cross-session narrative below the
// templated headline insight. Receives a possibly-null narrative; returns
// null in that case so the page omits the section entirely.
import { Card, CardContent } from "@/components/ui/card";
import type { CrossSessionNarrative } from "@/lib/results/llm-insight-provider";

type Props = {
  narrative: CrossSessionNarrative | null;
};

export function CrossSessionInsight({ narrative }: Props) {
  if (!narrative) return null;
  return (
    <Card
      data-testid="cross-session-insight"
      className="border-brand-500/30 bg-brand-500/[0.06]"
    >
      <CardContent className="px-4 py-4 sm:px-6 sm:py-5">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Patterns across recent sessions
        </p>
        <p
          data-testid="cross-session-insight-summary"
          className="mt-1.5 text-sm leading-relaxed text-text"
        >
          {narrative.summary}
        </p>
        {narrative.recurringPatterns.length > 0 ? (
          <ul className="mt-3 space-y-2 text-sm">
            {narrative.recurringPatterns.map((p, i) => (
              <li
                key={`${p.topic}-${i}`}
                data-testid="cross-session-insight-pattern"
                className="flex flex-col gap-0.5 rounded-md border border-border bg-surface px-3 py-2 sm:flex-row sm:items-baseline sm:gap-3"
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
                  {p.topic}
                </span>
                <span className="text-text-muted">{p.observation}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

import Link from "next/link";
import { ArrowRight, CircleCheck, Clock, Flag, Gauge, Sparkles, Wand2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { InsightCopy } from "@/lib/results/insights";

const HEADLINE_ICON: Record<InsightCopy["headlineKey"], LucideIcon> = {
  fast_failing: Gauge,
  fast_inaccurate: Gauge,
  slow_accurate: Clock,
  abandoned_well: Flag,
  time_ran_out: Clock,
  strong_session: CircleCheck,
  mixed: Sparkles,
};

export function ResultsInsight({ insight }: { insight: InsightCopy }) {
  const Icon = HEADLINE_ICON[insight.headlineKey] ?? Wand2;
  return (
    <Card
      data-testid="results-insight"
      data-headline-key={insight.headlineKey}
      className="gap-0"
    >
      <div className="px-5 py-5 sm:px-6 sm:py-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-500/15 text-brand-300"
          >
            <Icon className="size-5" />
          </span>
          <h2
            data-testid="results-insight-headline"
            className="text-lg font-semibold leading-snug text-text sm:text-xl"
          >
            {insight.headline}
          </h2>
        </div>

        {insight.takeaways.length > 0 ? (
          <ul
            data-testid="results-insight-takeaways"
            className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-text-muted"
          >
            {insight.takeaways.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        ) : null}

        {insight.suggestion ? (
          <div className="mt-5">
            <Button asChild>
              <Link
                href={insight.suggestion.href}
                data-testid="results-insight-suggestion"
              >
                {insight.suggestion.label}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

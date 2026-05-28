import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireUser } from "@/lib/session";
import { getTrainerResults, loadTrainerSession } from "@/lib/practice/trainer";
import { ResultsInsight } from "@/app/ResultsInsight";
import { CrossSessionInsight } from "@/components/cross-session-insight";
import { DevFixtureBanner } from "@/app/DevFixtureBanner";
import { loadSessionContextForInsight } from "@/lib/results/load-session-context";
import { loadCrossSessionContext } from "@/lib/results/cross-session-context";
import { llmCrossSessionInsight } from "@/lib/results/llm-insight-provider";
import { defaultInsightProvider } from "@/lib/results/insights";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OutcomeBreakdown } from "@/components/outcome-breakdown";
import { MODULE_LABELS } from "@/components/modules";
import type { Module } from "@/db/enums";

type Props = { params: Promise<{ sessionId: string }> };

export default async function PacingResultsPage({ params }: Props) {
  const { sessionId } = await params;
  const cu = await requireUser();
  const sess = await loadTrainerSession(sessionId).catch(() => null);
  if (!sess) notFound();
  if (sess.userId !== cu.user.id) redirect("/practice/pacing/start");

  const r = await getTrainerResults(sessionId);
  const ctx = await loadSessionContextForInsight(
    sessionId,
    "pacing_trainer",
    r.module as Module,
  );
  const insight = defaultInsightProvider(ctx);
  const crossCtx = await loadCrossSessionContext({
    userId: cu.user.id,
    currentSessionId: sessionId,
    current: ctx,
  });
  const narrative = await llmCrossSessionInsight(crossCtx, {
    userId: cu.user.id,
    currentSessionId: sessionId,
  });
  const moduleName = MODULE_LABELS[r.module as keyof typeof MODULE_LABELS] ?? r.module;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <DevFixtureBanner />

      <header className="mt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Practice · Results
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Session results
        </h1>
        <p className="mt-1.5 text-sm text-text-muted">
          {moduleName} · <span className="tabular-nums">{r.totalQuestions}</span>{" "}
          question{r.totalQuestions === 1 ? "" : "s"}
        </p>
      </header>

      <section className="mt-6">
        <ResultsInsight insight={insight} />
      </section>

      {narrative ? (
        <section className="mt-4">
          <CrossSessionInsight narrative={narrative} />
        </section>
      ) : null}

      <section className="mt-6 space-y-4" data-testid="results-summary">
        <OutcomeBreakdown counts={r.classificationCounts} />

        <Card className="gap-0">
          <div className="grid grid-cols-1 gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-2 sm:px-6 sm:py-5">
            <div>
              <p className="text-xs uppercase tracking-wide text-text-subtle">
                Median time
              </p>
              <p
                data-testid="results-median"
                className="mt-0.5 text-base font-semibold tabular-nums text-text"
              >
                {r.medianTimeSeconds == null ? "—" : `${r.medianTimeSeconds.toFixed(0)}s`}
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-text-subtle">
                Within target
              </p>
              <p
                data-testid="results-within-ratio"
                className="mt-0.5 text-base font-semibold tabular-nums text-text"
              >
                {r.withinTargetRatio == null
                  ? "—"
                  : `${Math.round(r.withinTargetRatio * 100)}%`}
              </p>
            </div>
          </div>
        </Card>

        <p className="text-xs text-text-muted">
          <Link
            href={`/sessions/${sessionId}`}
            data-testid="results-session-review-link"
            className="font-medium text-brand-400 underline-offset-2 hover:underline"
          >
            See every question →
          </Link>
        </p>
      </section>

      <div className="mt-8 flex flex-col gap-2 sm:flex-row">
        <Button asChild>
          <Link href="/practice/pacing/start">
            New session
            <ArrowRight />
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Dashboard</Link>
        </Button>
      </div>
    </main>
  );
}

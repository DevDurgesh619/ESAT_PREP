import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { loadMockSession } from "@/lib/mock/mock-session";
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

export default async function MockResultsPage({ params }: Props) {
  const { sessionId } = await params;
  const cu = await requireUser();
  const sess = await loadMockSession(sessionId).catch(() => null);
  if (!sess) notFound();
  if (sess.userId !== cu.user.id) redirect("/mock/start");

  const classRows = await db.execute(sql`
    SELECT outcome_classification, count(*)::int AS n
      FROM action
     WHERE context_session_id = ${sessionId}
     GROUP BY outcome_classification
  `);
  const counts: Record<string, number> = {};
  for (const r of classRows.rows)
    counts[String(r.outcome_classification)] = Number(r.n);

  const total = sess.state.total_questions;
  const correct = (counts["correct_fast"] ?? 0) + (counts["correct_slow"] ?? 0);
  const blanks = counts["unanswered"] ?? 0;

  const ctx = await loadSessionContextForInsight(
    sessionId,
    "mock",
    sess.state.module as Module,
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
  const moduleName =
    MODULE_LABELS[sess.state.module as keyof typeof MODULE_LABELS] ?? sess.state.module;

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <DevFixtureBanner />

      <header className="mt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Mock · Results
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Mock results
        </h1>
        <p className="mt-1.5 text-sm text-text-muted">
          {moduleName} · <span className="tabular-nums">{total}</span> question
          {total === 1 ? "" : "s"}
          {sess.status === "expired" ? " · timed out" : ""}
        </p>
      </header>

      <Card className="mt-6 gap-0" data-testid="results-summary">
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 px-4 py-5 sm:px-6 sm:py-6">
          <div>
            <p className="text-xs uppercase tracking-wide text-text-subtle">
              Raw score
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-text">
              <span data-testid="results-raw-score">{correct}</span>
              <span className="text-base font-medium text-text-subtle"> / {total}</span>
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-text-subtle">Blanks</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-text">
              <span data-testid="results-blanks">{blanks}</span>
            </p>
          </div>
        </div>
      </Card>

      <section className="mt-6">
        <ResultsInsight insight={insight} />
      </section>

      {narrative ? (
        <section className="mt-4">
          <CrossSessionInsight narrative={narrative} />
        </section>
      ) : null}

      <section className="mt-6">
        <OutcomeBreakdown counts={counts} />
        <p className="mt-3 text-xs text-text-muted">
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
          <Link href="/mock/start">
            New mock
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

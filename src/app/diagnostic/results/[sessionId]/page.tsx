import { notFound } from "next/navigation";
import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentSessions } from "@/db/schema/sessions";
import { diagnosticSubmissions } from "@/db/schema/diagnostic";
import type { DiagnosticResult } from "@/db/schema/diagnostic";
import {
  formatModuleRangeCopy,
  computeDiagnosticResult,
  type ResultActionInput,
} from "@/lib/diagnostic/compute-result";
import type { SessionStateDoc } from "@/db/schema/sessions";
import { ResultsInsight } from "@/app/ResultsInsight";
import { DevFixtureBanner } from "@/app/DevFixtureBanner";
import { loadSessionContextForInsight } from "@/lib/results/load-session-context";
import { defaultInsightProvider } from "@/lib/results/insights";
import { Card } from "@/components/ui/card";
import { ReadinessRangeBar } from "@/components/readiness-range-bar";
import { MODULE_LABELS } from "@/components/modules";
import type { Module } from "@/db/enums";
import { Button } from "@/components/ui/button";
import { auth } from "@/auth";
import {
  SENTINEL_USER_ID,
  submitDiagnosticForUser,
} from "@/lib/diagnostic/diagnostic-session";
import { TopicBreakdownSection } from "./TopicBreakdownSection";
import { EmailCaptureForm } from "./EmailCaptureForm";
import { OutcomeBreakdown } from "@/components/outcome-breakdown";

type Props = { params: Promise<{ sessionId: string }> };

const MODULE_LABEL = MODULE_LABELS;

async function loadOrComputeResult(
  sessionId: string,
): Promise<{
  result: DiagnosticResult;
  perModuleN: Record<string, number>;
  classificationCounts: Record<string, number>;
} | null> {
  // If a submission row already exists, prefer its stored result.
  const subs = await db
    .select({ resultSummary: diagnosticSubmissions.resultSummary })
    .from(diagnosticSubmissions)
    .where(eq(diagnosticSubmissions.diagnosticSessionId, sessionId))
    .limit(1);

  // Compute per-module N from the action rows attached to this session.
  const sessionRows = await db
    .select()
    .from(contentSessions)
    .where(eq(contentSessions.id, sessionId))
    .limit(1);
  const sessRow = sessionRows[0];
  if (!sessRow) return null;
  const state = sessRow.state as unknown as SessionStateDoc;
  const itemRows = await db.execute(sql`
    SELECT id, module::text AS module FROM content_item
     WHERE id = ANY(${sql.raw(`ARRAY[${state.questions.map((q) => `'${q.content_item_id}'`).join(",")}]::uuid[]`)})
  `);
  const moduleByItem: Record<string, string> = {};
  for (const r of itemRows.rows) moduleByItem[String(r.id)] = String(r.module);
  const perModuleN: Record<string, number> = {};
  for (const q of state.questions) {
    const m = moduleByItem[q.content_item_id];
    if (m) perModuleN[m] = (perModuleN[m] ?? 0) + 1;
  }

  if (subs[0]) {
    // Submitted — pull classification counts from the action rows.
    const classRows = await db.execute(sql`
      SELECT outcome_classification, count(*)::int AS n
        FROM action
       WHERE context_session_id = ${sessionId}
       GROUP BY outcome_classification
    `);
    const classificationCounts: Record<string, number> = {};
    for (const r of classRows.rows) {
      classificationCounts[String(r.outcome_classification)] = Number(r.n);
    }
    return {
      result: subs[0].resultSummary as DiagnosticResult,
      perModuleN,
      classificationCounts,
    };
  }

  // Pre-submit: compute on the fly from the in-progress state.questions
  // (the user hasn't entered their email yet, so no Action rows exist).
  // Cross-reference each question against its content_item + version to
  // derive the same fields submitDiagnostic would write.
  const itemDetailsRows = await db.execute(sql`
    SELECT ci.id              AS content_item_id,
           ci.module::text    AS module,
           ci.difficulty_band AS difficulty_band,
           ci.primary_topic_id AS primary_topic_id,
           civ.id             AS content_item_version_id,
           civ.target_seconds AS target_seconds,
           civ.correct_option_index AS correct_option_index
      FROM content_item ci
      JOIN content_item_version civ ON civ.content_item_id = ci.id
     WHERE civ.id = ANY(${sql.raw(`ARRAY[${state.questions.map((q) => `'${q.content_item_version_id}'`).join(",")}]::uuid[]`)})
  `);
  const detailsByVersion: Record<
    string,
    {
      module: string;
      difficultyBand: string;
      primaryTopicId: string | null;
      targetSeconds: number;
      correctOptionIndex: number | null;
    }
  > = {};
  for (const r of itemDetailsRows.rows) {
    detailsByVersion[String(r.content_item_version_id)] = {
      module: String(r.module),
      difficultyBand: String(r.difficulty_band),
      primaryTopicId: r.primary_topic_id ? String(r.primary_topic_id) : null,
      targetSeconds: Number(r.target_seconds),
      correctOptionIndex:
        r.correct_option_index === null ? null : Number(r.correct_option_index),
    };
  }

  // Topic level-1 lookup via recursive CTE.
  const topicIds = Array.from(
    new Set(
      Object.values(detailsByVersion)
        .map((d) => d.primaryTopicId)
        .filter(Boolean) as string[],
    ),
  );
  const topicRows = topicIds.length === 0 ? { rows: [] as Record<string, unknown>[] } : await db.execute(sql`
    WITH RECURSIVE up AS (
      SELECT id, parent_id, level, name, slug FROM topic
       WHERE id = ANY(${sql.raw(`ARRAY[${topicIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})
      UNION ALL
      SELECT t.id, t.parent_id, t.level, t.name, t.slug
        FROM topic t
        JOIN up ON up.parent_id = t.id
    )
    SELECT * FROM up
  `);
  const topicById: Record<
    string,
    { parentId: string | null; level: number; name: string; slug: string }
  > = {};
  for (const t of topicRows.rows) {
    topicById[String(t.id)] = {
      parentId: t.parent_id ? String(t.parent_id) : null,
      level: Number(t.level),
      name: String(t.name),
      slug: String(t.slug),
    };
  }
  function level1For(topicId: string | null) {
    if (!topicId) return { name: null, slug: null };
    let cur = topicById[topicId];
    while (cur && cur.level > 1 && cur.parentId) cur = topicById[cur.parentId];
    if (!cur) return { name: null, slug: null };
    return { name: cur.name, slug: cur.slug };
  }

  const inputs: ResultActionInput[] = state.questions.map((q) => {
    const d = detailsByVersion[q.content_item_version_id];
    if (!d) {
      return {
        module: "m1",
        difficultyBand: "unrated" as const,
        outcomeClassification: "unanswered",
        timeSpentSeconds: q.time_spent_seconds,
        targetSeconds: 60,
        primaryTopicLevel1Slug: null,
        primaryTopicLevel1Name: null,
        primaryTopicId: null,
        primaryTopicSlug: null,
        primaryTopicName: null,
      };
    }
    const lvl1 = level1For(d.primaryTopicId);
    const leaf = d.primaryTopicId ? topicById[d.primaryTopicId] : undefined;
    let cls: string;
    if (q.selected_option_index === null) cls = "unanswered";
    else if (q.selected_option_index === d.correctOptionIndex) {
      cls = q.time_spent_seconds <= d.targetSeconds ? "correct_fast" : "correct_slow";
    } else {
      cls = q.time_spent_seconds <= d.targetSeconds ? "wrong_fast" : "wrong_slow";
    }
    return {
      module: d.module,
      difficultyBand: d.difficultyBand as ResultActionInput["difficultyBand"],
      outcomeClassification: cls,
      timeSpentSeconds: q.time_spent_seconds,
      targetSeconds: d.targetSeconds,
      primaryTopicLevel1Slug: lvl1.slug,
      primaryTopicLevel1Name: lvl1.name,
      primaryTopicId: d.primaryTopicId,
      primaryTopicSlug: leaf?.slug ?? null,
      primaryTopicName: leaf?.name ?? null,
    };
  });
  const result = computeDiagnosticResult(inputs);

  const classificationCounts: Record<string, number> = {};
  for (const i of inputs) {
    const k = i.outcomeClassification;
    classificationCounts[k] = (classificationCounts[k] ?? 0) + 1;
  }

  return { result, perModuleN, classificationCounts };
}

export default async function DiagnosticResultsPage({ params }: Props) {
  const { sessionId } = await params;

  // Detect signed-in user + ownership. If the session was started while
  // authenticated, the ContentSession.userId is the real user (not the
  // sentinel) — we auto-submit (no email capture) and offer a CTA back
  // to the dashboard.
  const authSession = await auth();
  const sessUserRows = await db
    .select({
      userId: contentSessions.userId,
      sessionStatus: contentSessions.sessionStatus,
    })
    .from(contentSessions)
    .where(eq(contentSessions.id, sessionId))
    .limit(1);
  const sessUser = sessUserRows[0];
  const signedInUserId =
    typeof authSession?.user?.id === "string" ? authSession.user.id : null;
  const isOwnedByCurrentUser =
    sessUser != null &&
    sessUser.userId !== SENTINEL_USER_ID &&
    signedInUserId === sessUser.userId;

  // First-visit auto-submit: when the signed-in owner lands here and the
  // session hasn't been finalized yet, finalize it (write actions, submission
  // row, replan) before we render. Subsequent visits are idempotent no-ops.
  if (
    isOwnedByCurrentUser &&
    sessUser.sessionStatus === "in_progress" &&
    signedInUserId
  ) {
    await submitDiagnosticForUser(sessionId, signedInUserId);
  }

  const r = await loadOrComputeResult(sessionId);
  if (!r) notFound();

  const { result, perModuleN, classificationCounts } = r;
  const insightCtx = await loadSessionContextForInsight(
    sessionId,
    "diagnostic",
    null,
  );
  const insight = defaultInsightProvider(insightCtx);

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <DevFixtureBanner />

      <header className="mt-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Diagnostic · Results
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Your diagnostic result
        </h1>
        <p className="mt-1.5 max-w-xl text-sm text-text-muted">
          Range estimates with explicit confidence labels — never a single point
          score. Sample sizes are small, so confidence is honest.
        </p>
      </header>

      <section
        aria-labelledby="diag-modules-heading"
        className="mt-6 space-y-3"
        data-testid="diag-results"
      >
        <h2 id="diag-modules-heading" className="sr-only">
          Per-module readiness
        </h2>
        {result.modules_assessed.map((m) => {
          const range = result.per_module_estimated_range[m];
          const confidence = result.per_module_confidence[m];
          const sampleSize = perModuleN[m] ?? 0;
          return (
            <Card
              key={m}
              data-testid={`diag-module-${m}`}
              className="gap-0"
            >
              <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6 sm:py-5">
                <div className="sm:w-40 sm:shrink-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
                    Module
                  </p>
                  <p className="mt-0.5 text-base font-semibold text-text">
                    {MODULE_LABEL[m as keyof typeof MODULE_LABEL] ?? m}
                  </p>
                  {range && confidence ? (
                    <p className="mt-1 text-xs text-text-muted">
                      <span className="tabular-nums">{sampleSize}</span> question
                      {sampleSize === 1 ? "" : "s"} ·{" "}
                      <span className="capitalize">{confidence}</span> confidence
                    </p>
                  ) : null}
                </div>
                {range && confidence ? (
                  <div className="flex-1">
                    <ReadinessRangeBar
                      module={m as Module}
                      low={range.low}
                      high={range.high}
                      confidence={confidence}
                      sampleSize={sampleSize}
                    />
                  </div>
                ) : null}
              </div>
              {/* Spec §9 explicit-evidence copy as screen-reader fallback. Verbatim. */}
              <p className="sr-only">
                {formatModuleRangeCopy(m, sampleSize, range!, confidence!)}
              </p>
            </Card>
          );
        })}
      </section>

      <Card className="mt-4 gap-0">
        <div className="space-y-1.5 px-4 py-4 text-sm sm:px-6 sm:py-5">
          {result.single_or_flat_comparison_copy ? (
            <p data-testid="diagnostic-flat-copy" className="text-text-muted">
              {result.single_or_flat_comparison_copy}
            </p>
          ) : (
            <>
              <p>
                <span className="font-medium text-text">Strongest module:</span>{" "}
                <span className="text-text-muted">
                  {MODULE_LABEL[result.strongest_module as keyof typeof MODULE_LABEL] ??
                    result.strongest_module}
                </span>
              </p>
              <p>
                <span className="font-medium text-text">Weakest module:</span>{" "}
                <span className="text-text-muted">
                  {MODULE_LABEL[result.weakest_module as keyof typeof MODULE_LABEL] ??
                    result.weakest_module}
                </span>
              </p>
              {result.recommended_focus_topics.length > 0 ? (
                <p>
                  <span className="font-medium text-text">Suggested focus:</span>{" "}
                  <span className="text-text-muted">
                    {result.recommended_focus_topics.join(", ")}
                  </span>
                </p>
              ) : null}
            </>
          )}
          <p>
            <span className="font-medium text-text">Pacing:</span>{" "}
            <span className="text-text-muted">{result.pacing_summary}</span>
          </p>
        </div>
      </Card>

      <section className="mt-4">
        <OutcomeBreakdown counts={classificationCounts} />
      </section>

      {result.topic_breakdown && result.topic_breakdown.length > 0 ? (
        <TopicBreakdownSection breakdown={result.topic_breakdown} />
      ) : null}

      {insightCtx.perAction.length > 0 ? (
        <section className="mt-6">
          <ResultsInsight insight={insight} />
        </section>
      ) : null}

      {isOwnedByCurrentUser ? (
        <Card className="mt-6 gap-0">
          <div className="px-4 py-4 sm:px-6 sm:py-5">
            <h3 className="text-base font-semibold text-text">
              Result saved to your account
            </h3>
            <p className="mt-1 text-sm text-text-muted">
              Your readiness ranges and focus topics now feed your dashboard
              and task queue.
            </p>
            <div className="mt-4">
              <Button asChild>
                <Link
                  href="/dashboard"
                  data-testid="diag-go-to-dashboard"
                >
                  Go to dashboard
                </Link>
              </Button>
            </div>
          </div>
        </Card>
      ) : (
        <Card className="mt-6 gap-0">
          <div className="px-4 py-4 sm:px-6 sm:py-5">
            <h3 className="text-base font-semibold text-text">Save your result</h3>
            <p className="mt-1 text-sm text-text-muted">
              We’ll email it to you. Create an account to see deeper analysis
              and track changes over time.
            </p>
            <EmailCaptureForm />
          </div>
        </Card>
      )}
    </main>
  );
}

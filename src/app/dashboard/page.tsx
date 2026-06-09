import { redirect } from "next/navigation";
import Link from "next/link";
import { eq, sql } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { diagnosticSubmissions } from "@/db/schema/diagnostic";
import type { DiagnosticResult } from "@/db/schema/diagnostic";
import { loadReadinessForUser } from "@/lib/readiness/load-readiness";
import { loadFocusTopicsForUser } from "@/lib/readiness/focus-topics";
import { replanForUser } from "@/lib/curriculum/replan";
import type { Module } from "@/db/enums";
import { ReadinessSection } from "./ReadinessSection";
import { DiagnosticBanner } from "./DiagnosticBanner";
import { TaskQueue, type DashboardTask } from "./TaskQueue";
import { JeeFocusPanel } from "./JeeFocusPanel";
import { TopicInsightsSection } from "./TopicInsightsSection";
import { loadTopicInsightsForUser } from "@/lib/insights/topic-insights";
import { DevFixtureBanner } from "../DevFixtureBanner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function DashboardPage() {
  const cu = await requireUser();
  if (cu.user.status !== "active") redirect("/verify/pending");
  if (!cu.profile?.onboardingCompletedAt) redirect("/onboarding/courses");

  const userId = cu.user.id;
  const targetModules = (cu.profile.targetModules ?? []) as Module[];
  const parallelCurricula = cu.profile.parallelCurricula ?? [];
  const showJeeBadges =
    parallelCurricula.includes("jee_main") ||
    parallelCurricula.includes("jee_advanced");

  // Lazy replan — idempotent. Runs on every dashboard load.
  await replanForUser(userId, "dashboard_load");

  const [readiness, diagBanner, queuedTasks, focusTopics, topicInsights] =
    await Promise.all([
      loadReadinessForUser(userId),
      loadDiagnosticBanner(userId),
      loadDashboardTasks(userId),
      showJeeBadges
        ? loadFocusTopicsForUserWrapped(userId, targetModules)
        : Promise.resolve([]),
      loadTopicInsightsForUser(userId),
    ]);

  const firstName = cu.user.displayName?.split(" ")[0] ?? "there";
  // dashboard-target-modules testid renders the canonical enum codes
  // (m1, m2, bio, chem, phys). The Playwright happy-path asserts these
  // verbatim; friendlier labels are reserved for readiness cards.
  const targetModuleCodes = targetModules.join(", ");

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <DevFixtureBanner />

      <header className="relative mt-2 overflow-hidden rounded-xl border border-border bg-surface px-5 py-5 shadow-sm sm:px-6 sm:py-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-brand-500"
        />
        <p className="text-xs font-medium uppercase tracking-wide text-brand-300">
          Dashboard
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Welcome back, {firstName}.
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-text-muted">
          Range-based readiness with explicit confidence framing — never a point estimate.
        </p>
      </header>

      {diagBanner ? (
        <div className="mt-6">
          <DiagnosticBanner
            sessionId={diagBanner.sessionId}
            submittedAt={diagBanner.submittedAt}
            result={diagBanner.resultSummary}
          />
        </div>
      ) : (
        <Card className="mt-6 gap-0" data-testid="dashboard-take-diagnostic">
          <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
            <div>
              <h3 className="text-sm font-semibold text-text">
                Take the diagnostic
              </h3>
              <p className="mt-0.5 text-sm text-text-muted">
                A short, timed diagnostic gives you a per-module readiness
                range so your plan starts from the right baseline.
              </p>
            </div>
            <Button asChild className="self-start sm:self-auto">
              <Link
                href="/diagnostic/start"
                data-testid="dashboard-start-diagnostic"
              >
                Start diagnostic
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </Card>
      )}

      <section aria-labelledby="readiness-heading" className="mt-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="readiness-heading" className="text-lg font-semibold text-text">
            Readiness
          </h2>
        </div>
        <ReadinessSection readiness={readiness} />
      </section>

      <section aria-labelledby="topic-insights-heading" className="mt-8">
        <h2 id="topic-insights-heading" className="sr-only">
          Topic insights
        </h2>
        <TopicInsightsSection summary={topicInsights} />
      </section>

      {showJeeBadges ? (
        <section aria-labelledby="jee-heading" className="mt-8">
          <h2 id="jee-heading" className="sr-only">
            JEE focus areas
          </h2>
          <JeeFocusPanel topics={focusTopics} />
        </section>
      ) : null}

      <section aria-labelledby="today-heading" className="mt-8">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 id="today-heading" className="text-lg font-semibold text-text">
            Today
          </h2>
        </div>
        <TaskQueue tasks={queuedTasks} showJeeBadges={showJeeBadges} />
      </section>

      <section className="mt-8 grid gap-4 sm:grid-cols-[1fr_auto]">
        <Card className="gap-0">
          <div className="px-4 py-4 sm:px-6 sm:py-5">
            <h3 className="text-sm font-semibold text-text">Your plan</h3>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs uppercase tracking-wide text-text-subtle">
                  Modules
                </dt>
                <dd
                  data-testid="dashboard-target-modules"
                  className="mt-0.5 font-medium text-text"
                >
                  {targetModuleCodes || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-text-subtle">
                  Sitting
                </dt>
                <dd className="mt-0.5 font-medium text-text">
                  {cu.profile.targetSitting}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-text-subtle">
                  Hours / week
                </dt>
                <dd className="mt-0.5 font-medium text-text tabular-nums">
                  {cu.profile.weeklyHoursAvailable}
                </dd>
              </div>
            </dl>
          </div>
        </Card>
        <div className="flex flex-row gap-2 sm:flex-col">
          <Button asChild variant="outline" className="flex-1 sm:flex-initial">
            <Link href="/practice/pacing/start" data-testid="dashboard-pacing-link">
              Pacing trainer
              <ArrowRight />
            </Link>
          </Button>
          <Button asChild className="flex-1 sm:flex-initial">
            <Link href="/mock/start" data-testid="dashboard-mock-link">
              Start a mock
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>
    </main>
  );
}

async function loadDiagnosticBanner(userId: string): Promise<{
  sessionId: string;
  submittedAt: Date;
  resultSummary: DiagnosticResult;
} | null> {
  // Stage F.5: select diagnosticSessionId (FK → content_session.id) — the
  // diagnostic-results route at /diagnostic/results/[sessionId] is keyed on
  // content_session.id, not diagnostic_submission.id.
  const rows = await db
    .select({
      sessionId: diagnosticSubmissions.diagnosticSessionId,
      submittedAt: diagnosticSubmissions.submittedAt,
      resultSummary: diagnosticSubmissions.resultSummary,
    })
    .from(diagnosticSubmissions)
    .where(eq(diagnosticSubmissions.userId, userId))
    .orderBy(sql`${diagnosticSubmissions.submittedAt} DESC`)
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  // No time cutoff: once a student has a diagnostic on file, the dashboard
  // keeps showing it (linked from anonymous → user via linkDiagnosticToUser
  // at signup). A returner who took the diagnostic months ago and just signed
  // up should still see their result, not an empty dashboard.
  return {
    sessionId: row.sessionId,
    submittedAt: row.submittedAt,
    resultSummary: row.resultSummary as DiagnosticResult,
  };
}

async function loadDashboardTasks(userId: string): Promise<DashboardTask[]> {
  const rows = await db.execute(sql`
    WITH my_tasks AS (
      SELECT *
        FROM curriculum_task
       WHERE user_id = ${userId}
         AND status = 'pending'
    )
    SELECT t.id,
           t.task_type,
           t.content_filter,
           t.priority_weight,
           t.estimated_duration_minutes,
           t.prerequisite_task_ids,
           (
             SELECT count(*)::int
               FROM unnest(t.prerequisite_task_ids) p(id)
              WHERE NOT EXISTS (
                SELECT 1 FROM curriculum_task ct
                 WHERE ct.id = p.id AND ct.status = 'completed'
              )
           ) AS pending_prereqs
      FROM my_tasks t
     ORDER BY t.priority_weight DESC
     LIMIT 5
  `);
  return rows.rows.map((r) => {
    const cf = r.content_filter as
      | { modules?: string[]; metadata?: { jee_overlap_modal?: string } }
      | null;
    const mod = cf?.modules?.[0] ?? null;
    const jee = (cf?.metadata?.jee_overlap_modal ?? "na") as
      | "full"
      | "partial"
      | "none"
      | "na";
    return {
      id: String(r.id),
      taskType: String(r.task_type),
      module: mod,
      priorityWeight: Number(r.priority_weight),
      estimatedDurationMinutes: Number(r.estimated_duration_minutes),
      blocked: Number(r.pending_prereqs) > 0,
      jeeOverlapModal: jee,
    };
  });
}

async function loadFocusTopicsForUserWrapped(userId: string, targetModules: Module[]) {
  const readiness = await loadReadinessForUser(userId);
  return await loadFocusTopicsForUser({
    userId,
    targetModules,
    readiness,
  });
}


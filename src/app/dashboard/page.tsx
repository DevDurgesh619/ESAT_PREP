import { redirect } from "next/navigation";
import Link from "next/link";
import { signOut } from "@/auth";
import { eq, sql } from "drizzle-orm";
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

const DIAGNOSTIC_BANNER_WINDOW_DAYS = 14;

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

  const [readiness, diagBanner, queuedTasks, focusTopics] = await Promise.all([
    loadReadinessForUser(userId),
    loadDiagnosticBanner(userId),
    loadDashboardTasks(userId),
    showJeeBadges
      ? loadFocusTopicsForUserWrapped(userId, targetModules)
      : Promise.resolve([]),
  ]);

  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">Welcome, {cu.user.displayName}</h1>
      <p className="mt-2 text-sm text-gray-600">
        Module-level readiness with explicit confidence framing.
        Range-based — never a point estimate.
      </p>

      {diagBanner && (
        <div className="mt-4">
          <DiagnosticBanner
            submissionId={diagBanner.id}
            submittedAt={diagBanner.submittedAt}
            result={diagBanner.resultSummary}
          />
        </div>
      )}

      <div className="mt-6">
        <ReadinessSection readiness={readiness} />
      </div>

      {showJeeBadges && (
        <div className="mt-6">
          <JeeFocusPanel topics={focusTopics} />
        </div>
      )}

      <div className="mt-6">
        <TaskQueue tasks={queuedTasks} showJeeBadges={showJeeBadges} />
      </div>

      <div className="mt-6 rounded border border-gray-300 bg-white p-4 text-sm">
        <p>
          <strong>Target modules:</strong>{" "}
          <span data-testid="dashboard-target-modules">
            {targetModules.join(", ") || "—"}
          </span>
        </p>
        <p>
          <strong>Target sitting:</strong> {cu.profile.targetSitting}
        </p>
        <p>
          <strong>Weekly hours:</strong> {cu.profile.weeklyHoursAvailable}
        </p>
      </div>

      <div className="mt-6 flex gap-3">
        <Link
          href="/practice/pacing/start"
          className="rounded border border-gray-300 px-3 py-1 text-sm"
          data-testid="dashboard-pacing-link"
        >
          Pacing trainer
        </Link>
        <Link
          href="/mock/start"
          className="rounded border border-gray-300 px-3 py-1 text-sm"
          data-testid="dashboard-mock-link"
        >
          Start a mock
        </Link>
      </div>

      <form
        action={async () => {
          "use server";
          await signOut({ redirectTo: "/signin" });
        }}
        className="mt-6"
      >
        <button type="submit" className="rounded border border-gray-300 px-3 py-1 text-sm">
          Sign out
        </button>
      </form>
    </main>
  );
}

async function loadDiagnosticBanner(userId: string): Promise<{
  id: string;
  submittedAt: Date;
  resultSummary: DiagnosticResult;
} | null> {
  const rows = await db
    .select({
      id: diagnosticSubmissions.id,
      submittedAt: diagnosticSubmissions.submittedAt,
      resultSummary: diagnosticSubmissions.resultSummary,
    })
    .from(diagnosticSubmissions)
    .where(eq(diagnosticSubmissions.userId, userId))
    .orderBy(sql`${diagnosticSubmissions.submittedAt} DESC`)
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const daysAgo =
    (Date.now() - row.submittedAt.getTime()) / (24 * 60 * 60 * 1000);
  if (daysAgo > DIAGNOSTIC_BANNER_WINDOW_DAYS) return null;
  return {
    id: row.id,
    submittedAt: row.submittedAt,
    resultSummary: row.resultSummary as DiagnosticResult,
  };
}

async function loadDashboardTasks(userId: string): Promise<DashboardTask[]> {
  // Top 5 unblocked pending tasks ordered by priority desc.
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
  // Reuse readiness so the focus-topic query can scope to below-target modules.
  const readiness = await loadReadinessForUser(userId);
  return await loadFocusTopicsForUser({
    userId,
    targetModules,
    readiness,
  });
}

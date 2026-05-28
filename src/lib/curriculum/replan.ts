// Incremental replan per spec §8.3:
//   - Preserve in_progress tasks unchanged.
//   - Recompute priority weights for pending tasks; UPDATE only when changed.
//   - Mark stale pending tasks (whose generation_bucket has rolled over)
//     as 'skipped'.
//   - Top up missing tasks via generateTasksForUser.
//
// Single entry point for every replan trigger. Reasons are telemetry hints
// (and a future audit log surface); they do not change behavior.
import { eq, and, sql } from "drizzle-orm";
import { db } from "@/db";
import { curriculumTasks } from "@/db/schema/curriculum";
import { studentProfiles } from "@/db/schema/users";
import { loadReadinessForUser } from "@/lib/readiness/load-readiness";
import { applyJeeModulation, type JeeOverlap } from "./jee-modulation";
import {
  generateTasksForUser,
  type GeneratedSummary,
} from "./generate";
import { weekOfBucket } from "./task-key";
import type { Module } from "@/db/enums";

export type ReplanReason =
  | "dashboard_load"
  | "diagnostic_complete"
  | "mock_complete"
  | "trainer_complete"
  | "profile_changed"
  | "action_wrong_slow";

export type ReplanSummary = GeneratedSummary & {
  reweighted: number;
  skipped_stale: number;
};

export async function replanForUser(
  userId: string,
  _reason: ReplanReason,
): Promise<ReplanSummary> {
  const profile = await db
    .select({
      targetModules: studentProfiles.targetModules,
      parallelCurricula: studentProfiles.parallelCurricula,
      jeePriority: studentProfiles.jeePriority,
      weeklyHoursAvailable: studentProfiles.weeklyHoursAvailable,
    })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId))
    .limit(1);
  if (!profile[0]) {
    return { inserted: 0, skipped: 0, byType: {}, reweighted: 0, skipped_stale: 0 };
  }
  const targetModules = (profile[0].targetModules ?? []) as Module[];
  const readiness = await loadReadinessForUser(userId);

  // Pending tasks for this user.
  const pendingRows = await db.execute(sql`
    SELECT id,
           task_type,
           content_filter,
           priority_weight,
           (content_filter->'metadata'->>'task_key') AS task_key,
           (content_filter->'metadata'->>'jee_overlap_modal') AS jee_overlap_modal
      FROM curriculum_task
     WHERE user_id = ${userId}
       AND status = 'pending'
  `);

  let reweighted = 0;
  let skippedStale = 0;
  const currentWeek = weekOfBucket(new Date());

  // Walk pending tasks: drop stale, reweight non-stale.
  const staleIds: string[] = [];
  type UpdateRow = { id: string; newWeight: number };
  const updates: UpdateRow[] = [];

  for (const r of pendingRows.rows) {
    const id = String(r.id);
    const key = r.task_key === null ? "" : String(r.task_key);
    const modal = (r.jee_overlap_modal as JeeOverlap | undefined | null) ?? "na";

    // Stale = key references a week-of bucket that's now in the past.
    const m = /weekof:(\d{4}-\d{2})/.exec(key);
    if (m && `weekof:${m[1]}` !== currentWeek) {
      staleIds.push(id);
      skippedStale += 1;
      continue;
    }

    // Recompute weight from current readiness when this is a practice/mock task.
    const taskType = String(r.task_type);
    if (taskType === "practice_set" || taskType === "mock") {
      // Practice = inverse readiness; Mock = direct readiness.
      const cf = r.content_filter as { modules?: string[] } | null;
      const mod = cf?.modules?.[0] as Module | undefined;
      const rn = mod ? readiness.find((x) => x.module === mod) : undefined;
      const center = rn?.centerScore ?? null;
      const base =
        taskType === "practice_set"
          ? center === null
            ? 0.8
            : Math.max(0.05, Math.min(1.0, 1 - center / 9.0))
          : center === null
            ? 0.2
            : Math.max(0.1, Math.min(1.0, center / 9.0));
      const next = applyJeeModulation(base, modal, {
        parallelCurricula: profile[0].parallelCurricula ?? [],
        jeePriority: profile[0].jeePriority,
        weeklyHoursAvailable: profile[0].weeklyHoursAvailable,
      });
      const oldWeight = Number(r.priority_weight);
      if (Math.abs(next - oldWeight) > 1e-9) {
        updates.push({ id, newWeight: next });
      }
    }
  }

  // Drop stale.
  if (staleIds.length > 0) {
    for (const id of staleIds) {
      await db
        .update(curriculumTasks)
        .set({ status: "skipped", completedAt: sql`now()` })
        .where(
          and(
            eq(curriculumTasks.id, id),
            eq(curriculumTasks.status, "pending"),
          ),
        );
    }
  }

  // Apply weight changes.
  for (const u of updates) {
    await db
      .update(curriculumTasks)
      .set({ priorityWeight: u.newWeight })
      .where(
        and(
          eq(curriculumTasks.id, u.id),
          eq(curriculumTasks.status, "pending"),
        ),
      );
    reweighted += 1;
  }

  // Top up — generateTasksForUser is itself idempotent.
  const topUp = await generateTasksForUser(userId);

  void targetModules;
  return {
    inserted: topUp.inserted,
    skipped: topUp.skipped,
    byType: topUp.byType,
    reweighted,
    skipped_stale: skippedStale,
  };
}

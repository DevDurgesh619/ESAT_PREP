// Curriculum task generation — server-only.
//
// Spec §8.1 + user-revised thresholds (Stage F plan):
//   - bootstrap:       one diagnostic-recommendation task (or intro practice)
//   - practice_set:    one per target module per ISO week, weighted by
//                      inverse readiness, JEE-modulated
//   - mock:            one per target module, gated on the two most recent
//                      practice_sets via prerequisiteTaskIds
//   - review:          one per topic where ≥1 wrong_slow or
//                      wrong_strategic_abandon in the last 7 days
//   - rest:            one when the user has ≥1 Action on each of the
//                      last 14 calendar days
//
// Idempotency: deterministic taskKey stored on
// content_filter.metadata.task_key. The generator never inserts a duplicate.
//
// Pure helpers are extracted (decideTasks) so the test suite can exercise
// rule branches without a database. The server entry-point fetches all
// inputs once, calls decideTasks, then bulk-inserts the planned tasks.
import { and, eq, inArray } from "drizzle-orm";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import {
  curriculumTasks,
  type ContentFilter,
} from "@/db/schema/curriculum";
import { studentProfiles } from "@/db/schema/users";
import { diagnosticSubmissions } from "@/db/schema/diagnostic";
import type { Module } from "@/db/enums";
import { TASK_TYPES } from "@/db/enums";
type TaskType = (typeof TASK_TYPES)[number];
import {
  taskKeyForPracticeSet,
  taskKeyForMock,
  taskKeyForReview,
  taskKeyForRest,
  taskKeyForDiagnostic,
} from "./task-key";
import {
  applyJeeModulation,
  type JeeModulationProfile,
  type JeeOverlap,
} from "./jee-modulation";
import { loadReadinessForUser } from "@/lib/readiness/load-readiness";
import type { ReadinessResult } from "@/lib/readiness/compute-readiness";

// ── Plan output type ────────────────────────────────────────────────────────

export type PlannedTask = {
  taskType: TaskType;
  taskKey: string;
  module: Module | null;
  contentFilter: ContentFilter & { metadata?: Record<string, unknown> };
  priorityWeight: number;
  estimatedDurationMinutes: number;
  prerequisiteTaskIds: string[];
};

export type GeneratedSummary = {
  inserted: number;
  skipped: number;
  byType: Partial<Record<TaskType, number>>;
};

// ── Pure decision layer ─────────────────────────────────────────────────────

export type DecideInput = {
  profile: {
    targetModules: Module[];
    parallelCurricula: string[];
    jeePriority: JeeModulationProfile["jeePriority"];
    weeklyHoursAvailable: number;
  };
  readiness: ReadinessResult[];
  hasAnyAction: boolean;
  hasAnyDiagnostic: boolean;
  recentWrongSlowsByTopic: Map<string, { topicId: string; count: number }>;
  activeDailyStreak: number;
  // Per-module modal jee_overlap precomputed from the eligible pool.
  modalJeeOverlapByModule: Partial<Record<Module, JeeOverlap>>;
  // Per-topic modal jee_overlap for review tasks.
  modalJeeOverlapByTopic: Map<string, JeeOverlap>;
  // Existing pending+in_progress task keys, so we can skip duplicates.
  existingTaskKeys: Set<string>;
  // Recent practice_set task IDs per module (for mock prerequisite chaining).
  recentPracticeIdsByModule: Map<Module, string[]>;
  // Current date for week/day-bucketing.
  now: Date;
};

export function decideTasks(input: DecideInput): PlannedTask[] {
  const planned: PlannedTask[] = [];
  const profile = input.profile;
  const jeeProfile: JeeModulationProfile = {
    parallelCurricula: profile.parallelCurricula,
    jeePriority: profile.jeePriority,
    weeklyHoursAvailable: profile.weeklyHoursAvailable,
  };

  // 1. Bootstrap: brand-new student (no actions, no diagnostic done).
  if (!input.hasAnyAction && !input.hasAnyDiagnostic) {
    const key = taskKeyForDiagnostic();
    if (!input.existingTaskKeys.has(key)) {
      planned.push({
        taskType: "diagnostic",
        taskKey: key,
        module: null,
        contentFilter: { count: 12, metadata: { task_key: key } },
        priorityWeight: 1.0,
        estimatedDurationMinutes: 20,
        prerequisiteTaskIds: [],
      });
    }
  }

  // 2. Per-module practice sets.
  for (const m of profile.targetModules) {
    const key = taskKeyForPracticeSet(m, input.now);
    if (input.existingTaskKeys.has(key)) continue;
    const r = input.readiness.find((x) => x.module === m);
    const center = r?.centerScore ?? null;
    // Inverse readiness; weaker → higher weight. When no data, prioritize highly.
    const base =
      center === null ? 0.8 : Math.max(0.05, Math.min(1.0, 1 - center / 9.0));
    const modal = input.modalJeeOverlapByModule[m] ?? "na";
    const weight = applyJeeModulation(base, modal, jeeProfile);
    planned.push({
      taskType: "practice_set",
      taskKey: key,
      module: m,
      contentFilter: {
        modules: [m],
        count: 10,
        exclude_seen_recently_days: 7,
        metadata: { task_key: key, jee_overlap_modal: modal },
      },
      priorityWeight: weight,
      estimatedDurationMinutes: 20,
      prerequisiteTaskIds: [],
    });
  }

  // 3. Per-module mocks, gated on recent practice_sets.
  for (const m of profile.targetModules) {
    const key = taskKeyForMock(m);
    if (input.existingTaskKeys.has(key)) continue;
    const r = input.readiness.find((x) => x.module === m);
    const center = r?.centerScore ?? null;
    // Mocks weight toward fluent students; low when readiness is unknown.
    const base = center === null ? 0.2 : Math.max(0.1, Math.min(1.0, center / 9.0));
    const modal = input.modalJeeOverlapByModule[m] ?? "na";
    const weight = applyJeeModulation(base, modal, jeeProfile);
    const prereqs = input.recentPracticeIdsByModule.get(m) ?? [];
    planned.push({
      taskType: "mock",
      taskKey: key,
      module: m,
      contentFilter: {
        modules: [m],
        count: 27,
        metadata: { task_key: key, jee_overlap_modal: modal },
      },
      priorityWeight: weight,
      estimatedDurationMinutes: 40,
      prerequisiteTaskIds: prereqs.slice(0, 2),
    });
  }

  // 4. Review tasks for topics with recent wrong_slow / wrong_strategic_abandon.
  for (const [topicId, info] of input.recentWrongSlowsByTopic) {
    if (info.count < 1) continue;
    const key = taskKeyForReview(topicId, input.now);
    if (input.existingTaskKeys.has(key)) continue;
    const modal = input.modalJeeOverlapByTopic.get(topicId) ?? "na";
    const weight = applyJeeModulation(0.6, modal, jeeProfile);
    planned.push({
      taskType: "review",
      taskKey: key,
      module: null,
      contentFilter: {
        topic_ids: [topicId],
        count: 5,
        metadata: { task_key: key, jee_overlap_modal: modal },
      },
      priorityWeight: weight,
      estimatedDurationMinutes: 10,
      prerequisiteTaskIds: [],
    });
  }

  // 5. Rest task on 14-day active streak.
  if (input.activeDailyStreak >= 14) {
    const key = taskKeyForRest(input.now);
    if (!input.existingTaskKeys.has(key)) {
      planned.push({
        taskType: "rest",
        taskKey: key,
        module: null,
        contentFilter: { count: 0, metadata: { task_key: key } },
        priorityWeight: 0.9,
        estimatedDurationMinutes: 0,
        prerequisiteTaskIds: [],
      });
    }
  }

  return planned;
}

// ── Server entry-point ──────────────────────────────────────────────────────

async function fetchExistingTaskKeys(userId: string): Promise<Set<string>> {
  const rows = await db.execute(sql`
    SELECT (content_filter->'metadata'->>'task_key') AS task_key
      FROM curriculum_task
     WHERE user_id = ${userId}
       AND status IN ('pending', 'in_progress')
       AND content_filter->'metadata' ? 'task_key'
  `);
  return new Set(rows.rows.map((r) => String(r.task_key)));
}

async function fetchRecentPracticeIdsByModule(
  userId: string,
): Promise<Map<Module, string[]>> {
  const rows = await db.execute(sql`
    SELECT id, content_filter->'modules' AS modules
      FROM curriculum_task
     WHERE user_id = ${userId}
       AND task_type = 'practice_set'
     ORDER BY generated_at DESC
     LIMIT 20
  `);
  const out = new Map<Module, string[]>();
  for (const r of rows.rows) {
    const mods = (r.modules as unknown as string[] | null) ?? [];
    if (mods.length === 0) continue;
    const m = mods[0] as Module;
    const list = out.get(m) ?? [];
    list.push(String(r.id));
    out.set(m, list);
  }
  return out;
}

async function fetchRecentWrongSlowsByTopic(
  userId: string,
): Promise<Map<string, { topicId: string; count: number }>> {
  const rows = await db.execute(sql`
    SELECT ci.primary_topic_id AS topic_id,
           count(*)::int       AS n
      FROM action a
      JOIN content_item ci ON ci.id = a.content_item_id
     WHERE a.user_id = ${userId}
       AND a.occurred_at > now() - INTERVAL '7 days'
       AND a.outcome_classification IN ('wrong_slow', 'wrong_strategic_abandon')
     GROUP BY ci.primary_topic_id
  `);
  const out = new Map<string, { topicId: string; count: number }>();
  for (const r of rows.rows) {
    if (!r.topic_id) continue;
    out.set(String(r.topic_id), { topicId: String(r.topic_id), count: Number(r.n) });
  }
  return out;
}

async function fetchActiveDailyStreak(userId: string): Promise<number> {
  const rows = await db.execute(sql`
    WITH days AS (
      SELECT DISTINCT date_trunc('day', occurred_at AT TIME ZONE 'UTC')::date AS d
        FROM action
       WHERE user_id = ${userId}
         AND occurred_at > now() - INTERVAL '30 days'
    ),
    today AS (SELECT (now() AT TIME ZONE 'UTC')::date AS d),
    seq AS (
      SELECT generate_series(0, 29) AS i
    )
    SELECT count(*)::int AS streak
      FROM seq, today
     WHERE (today.d - i) IN (SELECT d FROM days)
       AND NOT EXISTS (
         SELECT 1 FROM generate_series(0, i) AS k
          WHERE (today.d - k) NOT IN (SELECT d FROM days)
       )
  `);
  return Number(rows.rows[0]?.streak ?? 0);
}

async function fetchModalJeeOverlapByModule(
  targetModules: Module[],
): Promise<Partial<Record<Module, JeeOverlap>>> {
  if (targetModules.length === 0) return {};
  const rows = await db.execute(sql`
    SELECT ci.module::text AS module,
           ci.jee_overlap  AS jee_overlap,
           count(*)::int   AS n
      FROM content_item ci
     WHERE ci.module::text = ANY(${sql.raw(`ARRAY[${targetModules.map((m) => `'${m}'`).join(",")}]::text[]`)})
       AND ci.status = 'active'
       AND ci.item_type = 'exam_item'
       AND ci.current_version_id IS NOT NULL
     GROUP BY ci.module, ci.jee_overlap
  `);
  const tally: Record<string, Record<string, number>> = {};
  for (const r of rows.rows) {
    const m = String(r.module);
    tally[m] ??= {};
    tally[m][String(r.jee_overlap)] = Number(r.n);
  }
  const out: Partial<Record<Module, JeeOverlap>> = {};
  for (const m of targetModules) {
    const counts = tally[m] ?? {};
    let best: JeeOverlap = "na";
    let bestN = -1;
    for (const [k, n] of Object.entries(counts)) {
      if (n > bestN) {
        best = k as JeeOverlap;
        bestN = n;
      }
    }
    out[m] = bestN >= 0 ? best : "na";
  }
  return out;
}

async function fetchModalJeeOverlapByTopic(
  topicIds: string[],
): Promise<Map<string, JeeOverlap>> {
  if (topicIds.length === 0) return new Map();
  const rows = await db.execute(sql`
    SELECT ci.primary_topic_id AS topic_id,
           ci.jee_overlap       AS jee_overlap,
           count(*)::int        AS n
      FROM content_item ci
     WHERE ci.primary_topic_id = ANY(${sql.raw(`ARRAY[${topicIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})
       AND ci.status = 'active'
       AND ci.item_type = 'exam_item'
       AND ci.current_version_id IS NOT NULL
     GROUP BY ci.primary_topic_id, ci.jee_overlap
  `);
  const tally: Record<string, Record<string, number>> = {};
  for (const r of rows.rows) {
    const t = String(r.topic_id);
    tally[t] ??= {};
    tally[t][String(r.jee_overlap)] = Number(r.n);
  }
  const out = new Map<string, JeeOverlap>();
  for (const t of topicIds) {
    const counts = tally[t] ?? {};
    let best: JeeOverlap = "na";
    let bestN = -1;
    for (const [k, n] of Object.entries(counts)) {
      if (n > bestN) {
        best = k as JeeOverlap;
        bestN = n;
      }
    }
    out.set(t, bestN >= 0 ? best : "na");
  }
  return out;
}

export async function generateTasksForUser(userId: string): Promise<GeneratedSummary> {
  const [profileRows, readiness, existingKeys, recentPracticeIdsByModule, wrongs, streak, _diagSubs] =
    await Promise.all([
      db
        .select({
          targetModules: studentProfiles.targetModules,
          parallelCurricula: studentProfiles.parallelCurricula,
          jeePriority: studentProfiles.jeePriority,
          weeklyHoursAvailable: studentProfiles.weeklyHoursAvailable,
        })
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, userId))
        .limit(1),
      loadReadinessForUser(userId),
      fetchExistingTaskKeys(userId),
      fetchRecentPracticeIdsByModule(userId),
      fetchRecentWrongSlowsByTopic(userId),
      fetchActiveDailyStreak(userId),
      db
        .select({ id: diagnosticSubmissions.id })
        .from(diagnosticSubmissions)
        .where(eq(diagnosticSubmissions.userId, userId))
        .limit(1),
    ]);

  const profile = profileRows[0];
  if (!profile) return { inserted: 0, skipped: 0, byType: {} };

  const hasAnyAction = readiness.some((r) => r.sampleSize > 0);
  const hasAnyDiagnostic = _diagSubs.length > 0;

  const targetModules = (profile.targetModules ?? []) as Module[];
  const modalJeeOverlapByModule = await fetchModalJeeOverlapByModule(targetModules);
  const modalJeeOverlapByTopic = await fetchModalJeeOverlapByTopic(
    Array.from(wrongs.keys()),
  );

  const planned = decideTasks({
    profile: {
      targetModules,
      parallelCurricula: profile.parallelCurricula ?? [],
      jeePriority: profile.jeePriority,
      weeklyHoursAvailable: profile.weeklyHoursAvailable,
    },
    readiness,
    hasAnyAction,
    hasAnyDiagnostic,
    recentWrongSlowsByTopic: wrongs,
    activeDailyStreak: streak,
    modalJeeOverlapByModule,
    modalJeeOverlapByTopic,
    existingTaskKeys: existingKeys,
    recentPracticeIdsByModule,
    now: new Date(),
  });

  if (planned.length === 0) {
    return { inserted: 0, skipped: 0, byType: {} };
  }

  // Bulk insert all planned tasks.
  await db.insert(curriculumTasks).values(
    planned.map((p) => ({
      userId,
      taskType: p.taskType,
      contentFilter: p.contentFilter,
      prerequisiteTaskIds: p.prerequisiteTaskIds,
      priorityWeight: p.priorityWeight,
      estimatedDurationMinutes: p.estimatedDurationMinutes,
      status: "pending" as const,
      generatedBy: "system" as const,
    })),
  );

  const byType: Partial<Record<TaskType, number>> = {};
  for (const p of planned) byType[p.taskType] = (byType[p.taskType] ?? 0) + 1;
  return { inserted: planned.length, skipped: 0, byType };
}

// Re-export for tests that want raw access to inArray/and (silence noise).
void inArray;
void and;

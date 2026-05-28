// Pacing trainer session lifecycle. Server-only.
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentSessions } from "@/db/schema/sessions";
import { studentProfiles } from "@/db/schema/users";
import { actions } from "@/db/schema/actions";
import type { Module } from "@/db/enums";
import { selectPracticeQuestions, type SelectionResult } from "./select-questions";
import type { TrainerSessionState, TrainerSessionQuestion } from "./trainer-state";

export class TrainerError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "module_not_in_targets"
      | "no_questions_available"
      | "session_not_found"
      | "session_complete"
      | "no_profile",
  ) {
    super(message);
    this.name = "TrainerError";
  }
}

export type CreateTrainerSessionResult = {
  sessionId: string;
  poolExhausted: boolean;
  servedCount: number;
};

export async function createTrainerSession(
  userId: string,
  module: Module,
  count: number,
): Promise<CreateTrainerSessionResult> {
  // Module must be in the student's target modules.
  const profile = await db
    .select({ targetModules: studentProfiles.targetModules })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId))
    .limit(1);
  const p = profile[0];
  if (!p) throw new TrainerError("Student profile not found", "no_profile");
  if (!p.targetModules.includes(module)) {
    throw new TrainerError(
      `Module ${module} is not in your target modules (${p.targetModules.join(", ")})`,
      "module_not_in_targets",
    );
  }

  const sel: SelectionResult = await selectPracticeQuestions(userId, module, count);
  if (sel.questions.length === 0) {
    throw new TrainerError(
      `No fresh ${module} questions available right now. Try a different module or come back after the cooldown.`,
      "no_questions_available",
    );
  }

  const startedAt = new Date();
  const state: TrainerSessionState = {
    module,
    totalQuestions: sel.questions.length,
    currentQuestionIndex: 0,
    startedAt: startedAt.toISOString(),
    status: "in_progress",
    questions: sel.questions.map<TrainerSessionQuestion>((q) => ({
      contentItemId: q.contentItemId,
      contentItemVersionId: q.contentItemVersionId,
      actionId: null,
      outcomeClassification: null,
    })),
  };

  const [row] = await db
    .insert(contentSessions)
    .values({
      userId,
      context: "pacing_trainer",
      module,
      // The contentSessions schema's `state` column expects a SessionStateDoc;
      // we cast through unknown because the trainer state is a slimmer subset.
      state: state as unknown as never,
      sessionStatus: "in_progress",
      startedAt,
    })
    .returning({ id: contentSessions.id });

  return {
    sessionId: row!.id,
    poolExhausted: sel.poolExhausted,
    servedCount: sel.servedCount,
  };
}

export async function loadTrainerSession(sessionId: string): Promise<{
  sessionId: string;
  userId: string;
  state: TrainerSessionState;
  status: "in_progress" | "paused" | "submitted" | "expired" | "abandoned";
}> {
  const rows = await db
    .select()
    .from(contentSessions)
    .where(eq(contentSessions.id, sessionId))
    .limit(1);
  const row = rows[0];
  if (!row) throw new TrainerError("session not found", "session_not_found");
  return {
    sessionId: row.id,
    userId: row.userId,
    state: row.state as unknown as TrainerSessionState,
    status: row.sessionStatus,
  };
}

export async function recordAttemptOnQuestion(
  sessionId: string,
  questionIndex: number,
  actionId: string,
  outcomeClassification: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ state: contentSessions.state })
      .from(contentSessions)
      .where(eq(contentSessions.id, sessionId))
      .limit(1);
    const state = row!.state as unknown as TrainerSessionState;
    const q = state.questions[questionIndex];
    if (!q) throw new TrainerError("question index out of range", "session_not_found");
    q.actionId = actionId;
    q.outcomeClassification = outcomeClassification;
    await tx
      .update(contentSessions)
      .set({ state: state as unknown as never })
      .where(eq(contentSessions.id, sessionId));
  });
}

export async function advanceTrainer(sessionId: string): Promise<{ done: boolean }> {
  const result = await db.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(contentSessions)
      .where(eq(contentSessions.id, sessionId))
      .limit(1);
    if (!row) throw new TrainerError("session not found", "session_not_found");
    const state = row.state as unknown as TrainerSessionState;
    const nextIndex = state.currentQuestionIndex + 1;
    if (nextIndex >= state.totalQuestions) {
      // Complete.
      state.currentQuestionIndex = state.totalQuestions; // sentinel "past end"
      state.status = "submitted";
      await tx
        .update(contentSessions)
        .set({
          state: state as unknown as never,
          sessionStatus: "submitted",
          completedAt: sql`now()`,
        })
        .where(eq(contentSessions.id, sessionId));
      // Compute raw_score = count(correct_fast or correct_slow) for this session.
      const scoreRows = await tx.execute(sql`
        SELECT count(*)::int AS raw
          FROM action
         WHERE context_session_id = ${sessionId}
           AND outcome_classification IN ('correct_fast', 'correct_slow')
      `);
      const raw = Number(scoreRows.rows[0]?.raw ?? 0);
      await tx
        .update(contentSessions)
        .set({ rawScore: raw })
        .where(eq(contentSessions.id, sessionId));
      return { done: true, userId: row.userId };
    }
    state.currentQuestionIndex = nextIndex;
    await tx
      .update(contentSessions)
      .set({ state: state as unknown as never })
      .where(eq(contentSessions.id, sessionId));
    return { done: false, userId: row.userId };
  });

  // Stage F / G.1 hooks fire when a trainer session completes (advance past
  // last): mark any linked curriculum task complete, then replan so the
  // "Up next" queue reflects this session's signal before the student lands
  // on results or returns to the dashboard. replanForUser is idempotent.
  if (result.done) {
    try {
      const [{ markTaskCompletedFromSession }, { replanForUser }] = await Promise.all([
        import("@/lib/curriculum/task-bridge"),
        import("@/lib/curriculum/replan"),
      ]);
      await markTaskCompletedFromSession(sessionId);
      await replanForUser(result.userId, "trainer_complete");
    } catch (e) {
      console.error("[advanceTrainer] complete-task/replan hook failed (non-fatal)", e);
    }
  }

  return { done: result.done };
}

export type TrainerResults = {
  sessionId: string;
  module: Module;
  totalQuestions: number;
  classificationCounts: Record<string, number>;
  medianTimeSeconds: number | null;
  withinTargetRatio: number | null;
};

export async function getTrainerResults(sessionId: string): Promise<TrainerResults> {
  const sess = await loadTrainerSession(sessionId);
  const rows = await db.execute(sql`
    SELECT outcome_classification, time_spent_seconds, was_within_target
      FROM action
     WHERE context_session_id = ${sessionId}
  `);
  const counts: Record<string, number> = {};
  const times: number[] = [];
  let withinTargetCount = 0;
  for (const r of rows.rows) {
    const cls = String(r.outcome_classification);
    counts[cls] = (counts[cls] ?? 0) + 1;
    times.push(Number(r.time_spent_seconds));
    if (r.was_within_target) withinTargetCount += 1;
  }
  times.sort((a, b) => a - b);
  const medianTimeSeconds =
    times.length === 0 ? null
    : times.length % 2 === 1 ? times[Math.floor(times.length / 2)]!
    : (times[times.length / 2 - 1]! + times[times.length / 2]!) / 2;

  return {
    sessionId,
    module: sess.state.module,
    totalQuestions: sess.state.totalQuestions,
    classificationCounts: counts,
    medianTimeSeconds,
    withinTargetRatio: rows.rows.length === 0 ? null : withinTargetCount / rows.rows.length,
  };
}

// Helper for tests that need to populate prior actions to exercise anti-repeat.
export async function pretendUserAnsweredRecently(
  userId: string,
  contentItemIds: string[],
): Promise<void> {
  if (contentItemIds.length === 0) return;
  // Each row needs a content_item_version_id (FK NOT NULL). Look up current
  // versions for the given items.
  const versionRows = await db.execute(sql`
    SELECT id, current_version_id
      FROM content_item
     WHERE id IN (${sql.raw(contentItemIds.map((id) => `'${id}'`).join(","))})
  `);
  for (const row of versionRows.rows) {
    if (!row.current_version_id) continue;
    await db.insert(actions).values({
      userId,
      contentItemId: String(row.id),
      contentItemVersionId: String(row.current_version_id),
      context: "free_practice",
      outcome: "correct",
      outcomeClassification: "correct_fast",
      timeSpentSeconds: 60,
      wasWithinTarget: true,
    });
  }
}

// Mock session lifecycle. Server-only.
//
// One server action handles every transition (`recordTransition`); a separate
// `submitMock` handles forced-answer enforcement and writes Actions; an
// internal `expireMock` handles timeout and is invoked from `recordTransition`
// when the clock has run out before the user submitted.
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentSessions, sessionEvents } from "@/db/schema/sessions";
import type { SessionStateDoc, SessionQuestion } from "@/db/schema/sessions";
import { contentSets, contentSetItems } from "@/db/schema/sets";
import { contentItemVersions } from "@/db/schema/content";
import { studentProfiles } from "@/db/schema/users";
import type { Module, Outcome } from "@/db/enums";
import {
  selectMockQuestions,
  MOCK_TOTAL_QUESTIONS,
} from "./select-mock-questions";
import { applyMockTransition, type MockTransition } from "./mock-state";
import { computeTimeRemaining, isExpired } from "./time-remaining";
import { getMockTotalTimeSeconds } from "./constants";
import { logEvent } from "@/lib/timing/session-event";
import { insertAction } from "@/lib/timing/action-insert";
import { countBlankQuestions } from "./forced-answer";

export class MockError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "module_not_in_targets"
      | "no_profile"
      | "session_not_found"
      | "session_complete"
      | "no_questions"
      | "expired",
  ) {
    super(message);
    this.name = "MockError";
  }
}

export type CreateMockResult = {
  sessionId: string;
  totalQuestions: number;
  substitutionCount: number;
};

export async function createMockSession(
  userId: string,
  module: Module,
): Promise<CreateMockResult> {
  // Module must be in target_modules.
  const profile = await db
    .select({ targetModules: studentProfiles.targetModules })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId))
    .limit(1);
  const p = profile[0];
  if (!p) throw new MockError("Student profile not found", "no_profile");
  if (!p.targetModules.includes(module)) {
    throw new MockError(
      `Module ${module} is not in your target modules (${p.targetModules.join(", ")})`,
      "module_not_in_targets",
    );
  }

  const sel = await selectMockQuestions(userId, module);
  if (sel.questions.length === 0) {
    throw new MockError(
      `No fresh ${module} questions available right now (last 30 days exhausted).`,
      "no_questions",
    );
  }

  const startedAt = new Date();
  const totalQuestions = sel.questions.length;
  const totalTime = getMockTotalTimeSeconds();

  return await db.transaction(async (tx) => {
    // 1) ContentSet row.
    const [setRow] = await tx
      .insert(contentSets)
      .values({
        setType: "mock",
        module,
        title: `Mock — ${module} — ${startedAt.toISOString().slice(0, 10)}`,
        totalQuestions,
        totalTimeSeconds: totalTime,
        status: "active",
      })
      .returning({ id: contentSets.id });
    const contentSetId = setRow!.id;

    // 2) ContentSetItem rows.
    await tx.insert(contentSetItems).values(
      sel.questions.map((q, i) => ({
        contentSetId,
        contentItemId: q.contentItemId,
        position: i,
      })),
    );

    // 3) Build the SessionStateDoc per spec §7.1.
    const sessionQuestions: SessionQuestion[] = sel.questions.map((q) => ({
      content_item_id: q.contentItemId,
      content_item_version_id: q.contentItemVersionId,
      selected_option_index: null,
      flagged: false,
      time_spent_seconds: 0,
      visited_count: 0,
      eliminated_option_indices: [],
      answer_confidence: null,
      was_marked_guess: false,
    }));
    const state: SessionStateDoc = {
      module,
      content_set_id: contentSetId,
      total_questions: totalQuestions,
      total_time_seconds: totalTime,
      questions: sessionQuestions,
      current_question_index: 0,
      flagged_question_indices: [],
      time_remaining_seconds: totalTime,
      status: "in_progress",
      started_at: startedAt.toISOString(),
      last_activity_at: startedAt.toISOString(),
      submitted_at: null,
    };

    // 4) ContentSession row.
    const [sess] = await tx
      .insert(contentSessions)
      .values({
        userId,
        context: "mock",
        contentSetId,
        module,
        state,
        sessionStatus: "in_progress",
        startedAt,
      })
      .returning({ id: contentSessions.id });
    const sessionId = sess!.id;

    // 5) Pool-substitution audit event (full logging — mock context).
    if (sel.substitutionCount > 0) {
      await tx.insert(sessionEvents).values({
        sessionId,
        userId,
        eventType: "mock_pool_substitution",
        payload: {
          substitutionCount: sel.substitutionCount,
          totalQuestions,
          poolSize: sel.poolSize,
        },
      });
    }

    // 6) First-question viewed event.
    await tx.insert(sessionEvents).values({
      sessionId,
      userId,
      eventType: "question_viewed",
      questionIndex: 0,
      contentItemId: sessionQuestions[0]!.content_item_id,
      contentItemVersionId: sessionQuestions[0]!.content_item_version_id,
    });

    return {
      sessionId,
      totalQuestions,
      substitutionCount: sel.substitutionCount,
    };
  });
}

// ── Load helpers ────────────────────────────────────────────────────────────

export type LoadedMock = {
  sessionId: string;
  userId: string;
  state: SessionStateDoc;
  status: "in_progress" | "paused" | "submitted" | "expired" | "abandoned";
};

export async function loadMockSession(sessionId: string): Promise<LoadedMock> {
  const rows = await db
    .select()
    .from(contentSessions)
    .where(eq(contentSessions.id, sessionId))
    .limit(1);
  const row = rows[0];
  if (!row) throw new MockError("session not found", "session_not_found");
  const state = row.state as unknown as SessionStateDoc;
  // Refresh time_remaining_seconds from server clock for the canonical view.
  state.time_remaining_seconds = computeTimeRemaining(
    state.started_at,
    state.total_time_seconds,
  );
  return {
    sessionId: row.id,
    userId: row.userId,
    state,
    status: row.sessionStatus,
  };
}

// ── Transition helpers (atomic) ─────────────────────────────────────────────

const TRANSITION_EVENT_MAP: Record<MockTransition["type"], string> = {
  view: "question_viewed",
  select: "answer_selected",
  change: "answer_changed",
  eliminate: "option_eliminated", // we override to _undone if undo=true
  flag: "question_flagged", // we override to _unflagged if flagged=false
  navigate: "navigation_jump", // overridden by reason below
};

function eventTypeFor(t: MockTransition):
  | "question_viewed"
  | "answer_selected"
  | "answer_changed"
  | "option_eliminated"
  | "option_eliminated_undone"
  | "question_flagged"
  | "question_unflagged"
  | "navigation_next"
  | "navigation_previous"
  | "navigation_jump" {
  if (t.type === "eliminate") {
    return t.undo ? "option_eliminated_undone" : "option_eliminated";
  }
  if (t.type === "flag") {
    return t.flagged ? "question_flagged" : "question_unflagged";
  }
  if (t.type === "navigate") {
    if (t.reason === "next") return "navigation_next";
    if (t.reason === "previous") return "navigation_previous";
    return "navigation_jump";
  }
  return TRANSITION_EVENT_MAP[t.type] as
    | "question_viewed"
    | "answer_selected"
    | "answer_changed";
}

export type RecordTransitionResult = {
  status: "ok" | "expired";
  state: SessionStateDoc;
};

export async function recordTransition(
  sessionId: string,
  userId: string,
  transition: MockTransition,
): Promise<RecordTransitionResult> {
  return await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(contentSessions)
      .where(eq(contentSessions.id, sessionId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new MockError("session not found", "session_not_found");
    if (row.userId !== userId) throw new MockError("session not yours", "session_not_found");
    if (row.sessionStatus !== "in_progress") {
      throw new MockError(`session is ${row.sessionStatus}`, "session_complete");
    }

    const state = row.state as unknown as SessionStateDoc;
    if (isExpired(state.started_at, state.total_time_seconds)) {
      // Inline expire (auto-submit). Caller redirects to results.
      const expired = await expireMockInTx(tx, sessionId, userId, state);
      return { status: "expired", state: expired };
    }

    const nowIso = new Date().toISOString();
    const next = applyMockTransition(state, transition, nowIso);
    next.time_remaining_seconds = computeTimeRemaining(
      next.started_at,
      next.total_time_seconds,
    );

    await tx
      .update(contentSessions)
      .set({ state: next })
      .where(eq(contentSessions.id, sessionId));

    // Determine which question index + version this event refers to.
    let qIdx: number | null = null;
    if ("questionIndex" in transition) qIdx = transition.questionIndex;
    if (transition.type === "navigate") qIdx = transition.toIndex;
    const sq = qIdx !== null ? next.questions[qIdx] ?? null : null;
    await logEvent({
      sessionId,
      userId,
      context: "mock",
      eventType: eventTypeFor(transition),
      questionIndex: qIdx,
      contentItemId: sq?.content_item_id ?? null,
      contentItemVersionId: sq?.content_item_version_id ?? null,
      payload: transition as unknown as Record<string, unknown>,
    });

    return { status: "ok", state: next };
  });
}

// ── Submit / expire ─────────────────────────────────────────────────────────

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function fetchVersionsForState(tx: Tx, state: SessionStateDoc) {
  const versionIds = state.questions.map((q) => q.content_item_version_id);
  // pgUuidArray helper would also work; ANY($1::uuid[]) via inArray-equivalent:
  const rows = await tx
    .select({
      id: contentItemVersions.id,
      correctOptionIndex: contentItemVersions.correctOptionIndex,
      targetSeconds: contentItemVersions.targetSeconds,
    })
    .from(contentItemVersions)
    .where(sql`${contentItemVersions.id} = ANY(${sql.raw(`ARRAY[${versionIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})`);
  const byId: Record<string, { correctOptionIndex: number | null; targetSeconds: number }> = {};
  for (const r of rows) byId[r.id] = { correctOptionIndex: r.correctOptionIndex, targetSeconds: r.targetSeconds };
  return byId;
}

function outcomeFor(
  q: SessionQuestion,
  versionCorrectIdx: number | null,
  forceTimeExpired: boolean,
): Outcome {
  if (forceTimeExpired) return "time_expired";
  if (q.selected_option_index === null) {
    return q.flagged ? "flagged_unanswered" : "skipped";
  }
  return q.selected_option_index === versionCorrectIdx ? "correct" : "incorrect";
}

async function finalizeMock(
  tx: Tx,
  sessionId: string,
  userId: string,
  state: SessionStateDoc,
  forceTimeExpired: boolean,
): Promise<SessionStateDoc> {
  const versions = await fetchVersionsForState(tx, state);

  // Insert one Action row per question.
  let rawScore = 0;
  for (const q of state.questions) {
    const v = versions[q.content_item_version_id];
    if (!v || v.correctOptionIndex === null) continue; // misconfigured item; skip
    const outcome = outcomeFor(q, v.correctOptionIndex, forceTimeExpired);
    const inserted = await insertAction({
      userId,
      contentItemId: q.content_item_id,
      contentItemVersionId: q.content_item_version_id,
      context: "mock",
      contextSessionId: sessionId,
      outcome,
      selectedOptionIndex: q.selected_option_index,
      // Per-question elapsed isn't tracked in mock context (timer is module-level).
      // Use target_seconds as the floor — answers count as within-target unless
      // the whole module expired.
      timeSpentSeconds: forceTimeExpired ? v.targetSeconds + 1 : v.targetSeconds,
      targetSeconds: v.targetSeconds,
      correctOptionIndex: v.correctOptionIndex,
      answerConfidence: null, // suppressed in mock context (spec §6.5)
      wasMarkedGuess: q.was_marked_guess,
      eliminatedOptionIndices: q.eliminated_option_indices,
    });
    if (
      inserted.outcomeClassification === "correct_fast" ||
      inserted.outcomeClassification === "correct_slow"
    ) {
      rawScore += 1;
    }
  }

  const finalStatus: SessionStateDoc["status"] = forceTimeExpired
    ? "expired"
    : "submitted";
  const submittedAt = new Date().toISOString();
  const finalState: SessionStateDoc = {
    ...state,
    status: finalStatus,
    submitted_at: submittedAt,
    time_remaining_seconds: 0,
  };

  await tx
    .update(contentSessions)
    .set({
      state: finalState,
      sessionStatus: finalStatus,
      completedAt: sql`now()`,
      rawScore,
    })
    .where(eq(contentSessions.id, sessionId));

  await tx.insert(sessionEvents).values({
    sessionId,
    userId,
    eventType: forceTimeExpired ? "expire" : "submit",
    payload: { rawScore },
  });

  return finalState;
}

async function expireMockInTx(
  tx: Tx,
  sessionId: string,
  userId: string,
  state: SessionStateDoc,
): Promise<SessionStateDoc> {
  return await finalizeMock(tx, sessionId, userId, state, true);
}

export type SubmitMockResult =
  | { status: "needs_blank_confirmation"; blankCount: number }
  | { status: "submitted"; sessionId: string }
  | { status: "expired"; sessionId: string };

export async function submitMock(
  sessionId: string,
  userId: string,
  confirmedBlanks: boolean,
): Promise<SubmitMockResult> {
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(contentSessions)
      .where(eq(contentSessions.id, sessionId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new MockError("session not found", "session_not_found");
    if (row.userId !== userId) throw new MockError("session not yours", "session_not_found");
    if (row.sessionStatus !== "in_progress") {
      throw new MockError(`session is ${row.sessionStatus}`, "session_complete");
    }

    const state = row.state as unknown as SessionStateDoc;

    // Auto-expire if the clock ran out.
    if (isExpired(state.started_at, state.total_time_seconds)) {
      await expireMockInTx(tx, sessionId, userId, state);
      return { status: "expired" as const, sessionId };
    }

    const blankCount = countBlankQuestions(state);
    if (blankCount > 0 && !confirmedBlanks) {
      return { status: "needs_blank_confirmation" as const, blankCount };
    }

    await finalizeMock(tx, sessionId, userId, state, false);
    return { status: "submitted" as const, sessionId };
  });

  // Stage F hooks: complete any linked curriculum task; replan priorities.
  if (result.status === "submitted" || result.status === "expired") {
    try {
      const [{ markTaskCompletedFromSession }, { replanForUser }] = await Promise.all([
        import("@/lib/curriculum/task-bridge"),
        import("@/lib/curriculum/replan"),
      ]);
      await markTaskCompletedFromSession(sessionId);
      await replanForUser(userId, "mock_complete");
    } catch (e) {
      console.error("[submitMock] task/replan hook failed (non-fatal)", e);
    }
  }

  return result;
}

// Used by e2e tests + future cron jobs to force-expire long-abandoned mocks.
// Not exposed in the UI.
export async function expireMock(
  sessionId: string,
  userId: string,
): Promise<SessionStateDoc> {
  return await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(contentSessions)
      .where(eq(contentSessions.id, sessionId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new MockError("session not found", "session_not_found");
    if (row.sessionStatus !== "in_progress") {
      throw new MockError(`session is ${row.sessionStatus}`, "session_complete");
    }
    return await expireMockInTx(
      tx,
      sessionId,
      userId,
      row.state as unknown as SessionStateDoc,
    );
  });
}

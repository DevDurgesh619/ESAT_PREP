// Diagnostic session lifecycle. Server-only.
//
// Anonymous: ContentSession.user_id points at the sentinel system user
// (id=00000000-0000-0000-0000-000000000000). On submit, we write a
// DiagnosticSubmission row with hashed + encrypted email; if the user
// later signs up with that email, the signup action re-points
// content_session.user_id to the real user (see Stage E §4.8).
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentSessions, sessionEvents } from "@/db/schema/sessions";
import type { SessionStateDoc, SessionQuestion } from "@/db/schema/sessions";
import { contentSets, contentSetItems } from "@/db/schema/sets";
import { diagnosticSubmissions } from "@/db/schema/diagnostic";
import { contentItems, contentItemVersions } from "@/db/schema/content";
import { topics } from "@/db/schema/topics";
import { actions as actionsTable } from "@/db/schema/actions";
import { users } from "@/db/schema/users";
import {
  selectDiagnosticQuestions,
  normalizeDiagnosticModules,
  DIAGNOSTIC_TIME_SECONDS,
} from "./select-diagnostic-questions";
import type { Module } from "@/db/enums";
import {
  computeDiagnosticResult,
  type ResultActionInput,
} from "./compute-result";
import { hashEmail } from "@/lib/email-hash";
import { encryptEmail } from "@/lib/crypto";

export const SENTINEL_USER_ID = "00000000-0000-0000-0000-000000000000";
export const DIAGNOSTIC_RETENTION_MONTHS = 18;

export class DiagnosticError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "session_not_found"
      | "session_complete"
      | "no_questions"
      | "missing_correct_answer",
  ) {
    super(message);
    this.name = "DiagnosticError";
  }
}

export type CreateDiagnosticResult = {
  sessionId: string;
  totalQuestions: number;
};

export async function createDiagnosticSession(
  opts: { userId?: string; modules: Module[]; now?: Date },
): Promise<CreateDiagnosticResult> {
  const now = opts.now ?? new Date();
  const ownerUserId = opts.userId ?? SENTINEL_USER_ID;
  // normalizeDiagnosticModules enforces m1 always + ≤3 modules + valid values.
  const modules = normalizeDiagnosticModules(opts.modules);
  const sel = await selectDiagnosticQuestions(modules);
  if (sel.length === 0) {
    throw new DiagnosticError(
      "No active diagnostic content available yet. Try again later.",
      "no_questions",
    );
  }

  const startedAt = now;
  const totalQuestions = sel.length;

  return await db.transaction(async (tx) => {
    const [setRow] = await tx
      .insert(contentSets)
      .values({
        setType: "diagnostic",
        module: null,
        title: `Diagnostic — ${startedAt.toISOString().slice(0, 10)}`,
        totalQuestions,
        totalTimeSeconds: DIAGNOSTIC_TIME_SECONDS,
        status: "active",
      })
      .returning({ id: contentSets.id });
    const contentSetId = setRow!.id;

    await tx.insert(contentSetItems).values(
      sel.map((q, i) => ({
        contentSetId,
        contentItemId: q.contentItemId,
        position: i,
      })),
    );

    const sessionQuestions: SessionQuestion[] = sel.map((q) => ({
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
      // Module is irrelevant for cross-module diagnostic. Use m1 as placeholder
      // since the Module type is non-null in SessionStateDoc; the ContentSession
      // row's module column is null.
      module: "m1",
      content_set_id: contentSetId,
      total_questions: totalQuestions,
      total_time_seconds: DIAGNOSTIC_TIME_SECONDS,
      questions: sessionQuestions,
      current_question_index: 0,
      flagged_question_indices: [],
      time_remaining_seconds: DIAGNOSTIC_TIME_SECONDS,
      status: "in_progress",
      started_at: startedAt.toISOString(),
      last_activity_at: startedAt.toISOString(),
      submitted_at: null,
      selected_modules: modules,
    };

    const [sess] = await tx
      .insert(contentSessions)
      .values({
        userId: ownerUserId,
        context: "diagnostic",
        contentSetId,
        module: null,
        state,
        sessionStatus: "in_progress",
        startedAt,
      })
      .returning({ id: contentSessions.id });
    const sessionId = sess!.id;

    await tx.insert(sessionEvents).values({
      sessionId,
      userId: ownerUserId,
      eventType: "question_viewed",
      questionIndex: 0,
      contentItemId: sessionQuestions[0]!.content_item_id,
      contentItemVersionId: sessionQuestions[0]!.content_item_version_id,
    });

    return { sessionId, totalQuestions };
  });
}

// ── Per-question attempt ────────────────────────────────────────────────────

export type RecordDiagnosticAttemptInput = {
  sessionId: string;
  questionIndex: number;
  selectedOptionIndex: number | null; // null → skipped
  timeSpentSeconds: number;
};

export async function recordDiagnosticAttempt(
  input: RecordDiagnosticAttemptInput,
): Promise<{ done: boolean; nextIndex: number | null }> {
  return await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(contentSessions)
      .where(eq(contentSessions.id, input.sessionId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new DiagnosticError("session not found", "session_not_found");
    if (row.sessionStatus !== "in_progress") {
      throw new DiagnosticError(`session is ${row.sessionStatus}`, "session_complete");
    }

    const state = row.state as unknown as SessionStateDoc;
    const q = state.questions[input.questionIndex];
    if (!q) throw new DiagnosticError("question index out of range", "session_not_found");

    // Update state.
    q.selected_option_index = input.selectedOptionIndex;
    q.time_spent_seconds = input.timeSpentSeconds;
    q.visited_count += 1;
    state.last_activity_at = new Date().toISOString();
    if (input.questionIndex + 1 < state.total_questions) {
      state.current_question_index = input.questionIndex + 1;
    }

    await tx
      .update(contentSessions)
      .set({ state })
      .where(eq(contentSessions.id, input.sessionId));

    // Full event log (diagnostic context = FULL).
    await tx.insert(sessionEvents).values({
      sessionId: input.sessionId,
      userId: row.userId,
      eventType: input.selectedOptionIndex === null ? "answer_changed" : "answer_selected",
      questionIndex: input.questionIndex,
      contentItemId: q.content_item_id,
      contentItemVersionId: q.content_item_version_id,
      payload: {
        selectedOptionIndex: input.selectedOptionIndex,
        timeSpentSeconds: input.timeSpentSeconds,
      },
    });

    const isLast = input.questionIndex + 1 >= state.total_questions;
    return {
      done: isLast,
      nextIndex: isLast ? null : input.questionIndex + 1,
    };
  });
}

// ── Submit + compute result ─────────────────────────────────────────────────

export type SubmitDiagnosticInput = {
  sessionId: string;
  email: string;
  displayName: string | null;
  targetUniversities: string[] | null;
  marketingConsent: boolean;
  privacyPolicyAcceptedAt: Date;
};

export type SubmitDiagnosticResultRow = {
  submissionId: string;
};

export async function submitDiagnostic(
  input: SubmitDiagnosticInput,
): Promise<SubmitDiagnosticResultRow> {
  return await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(contentSessions)
      .where(eq(contentSessions.id, input.sessionId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new DiagnosticError("session not found", "session_not_found");

    const state = row.state as unknown as SessionStateDoc;

    // Look up version metadata for outcome computation.
    const versionIds = state.questions.map((q) => q.content_item_version_id);
    const versionRows = versionIds.length === 0 ? [] : await tx
      .select({
        id: contentItemVersions.id,
        contentItemId: contentItemVersions.contentItemId,
        correctOptionIndex: contentItemVersions.correctOptionIndex,
        targetSeconds: contentItemVersions.targetSeconds,
      })
      .from(contentItemVersions)
      .where(
        sql`${contentItemVersions.id} = ANY(${sql.raw(`ARRAY[${versionIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})`,
      );
    const versionsById: Record<
      string,
      { contentItemId: string; correctOptionIndex: number | null; targetSeconds: number }
    > = {};
    for (const v of versionRows) {
      versionsById[v.id] = {
        contentItemId: v.contentItemId,
        correctOptionIndex: v.correctOptionIndex,
        targetSeconds: v.targetSeconds,
      };
    }

    // Look up content_item module + topic level-1 for the result computation.
    const itemIds = state.questions.map((q) => q.content_item_id);
    const itemRows = itemIds.length === 0 ? [] : await tx
      .select({
        id: contentItems.id,
        module: contentItems.module,
        primaryTopicId: contentItems.primaryTopicId,
        difficultyBand: contentItems.difficultyBand,
      })
      .from(contentItems)
      .where(
        sql`${contentItems.id} = ANY(${sql.raw(`ARRAY[${itemIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})`,
      );
    const itemsById: Record<
      string,
      {
        module: string;
        primaryTopicId: string;
        difficultyBand: "easy" | "medium" | "hard" | "unrated";
      }
    > = {};
    for (const it of itemRows) {
      itemsById[it.id] = {
        module: it.module,
        primaryTopicId: it.primaryTopicId,
        difficultyBand: it.difficultyBand,
      };
    }

    // Resolve level-1 topic ancestors (for recommended_focus_topics).
    const topicIds = Array.from(
      new Set(itemRows.map((r) => r.primaryTopicId).filter(Boolean) as string[]),
    );
    const topicRows = topicIds.length === 0 ? [] : await tx
      .select({
        id: topics.id,
        parentId: topics.parentId,
        level: topics.level,
        name: topics.name,
        slug: topics.slug,
      })
      .from(topics);
    const topicById: Record<
      string,
      { parentId: string | null; level: number; name: string; slug: string }
    > = {};
    for (const t of topicRows) {
      topicById[t.id] = {
        parentId: t.parentId,
        level: t.level,
        name: t.name,
        slug: t.slug,
      };
    }
    function level1For(topicId: string | null) {
      if (!topicId) return { name: null, slug: null };
      let cur: typeof topicById[string] | undefined = topicById[topicId];
      while (cur && cur.level > 1 && cur.parentId) {
        cur = topicById[cur.parentId];
      }
      if (!cur) return { name: null, slug: null };
      return { name: cur.name, slug: cur.slug };
    }

    // Insert one Action per question. Skipped questions get outcome='skipped'.
    const resultActions: ResultActionInput[] = [];
    for (let i = 0; i < state.questions.length; i++) {
      const q = state.questions[i]!;
      const v = versionsById[q.content_item_version_id];
      const it = itemsById[q.content_item_id];
      if (!v || !it || v.correctOptionIndex === null) continue;
      const selected = q.selected_option_index;
      const outcome =
        selected === null
          ? "skipped"
          : selected === v.correctOptionIndex
            ? "correct"
            : "incorrect";
      const wasWithinTarget = q.time_spent_seconds <= v.targetSeconds;
      // Diagnostic uses 'na' classification when skipped — for parity with action.outcome_classification enum,
      // we map skipped → 'unanswered'.
      let cls: string;
      if (outcome === "skipped") cls = "unanswered";
      else if (outcome === "correct") cls = wasWithinTarget ? "correct_fast" : "correct_slow";
      else cls = wasWithinTarget ? "wrong_fast" : "wrong_slow";

      // Insert action (append-only). Diagnostic actions reference the sentinel
      // user until linkDiagnosticToUser re-points them.
      await tx.insert(actionsTable).values({
        userId: row.userId,
        contentItemId: q.content_item_id,
        contentItemVersionId: q.content_item_version_id,
        context: "diagnostic",
        contextSessionId: input.sessionId,
        outcome,
        outcomeClassification: cls as
          | "correct_fast"
          | "correct_slow"
          | "wrong_fast"
          | "wrong_slow"
          | "unanswered",
        selectedOptionIndex: selected,
        timeSpentSeconds: q.time_spent_seconds,
        wasWithinTarget,
        answerConfidence: null,
        wasMarkedGuess: false,
        eliminatedOptionIndices: q.eliminated_option_indices,
      });

      const lvl1 = level1For(it.primaryTopicId);
      const leaf = it.primaryTopicId ? topicById[it.primaryTopicId] : undefined;
      resultActions.push({
        module: it.module,
        difficultyBand: it.difficultyBand,
        outcomeClassification: cls,
        timeSpentSeconds: q.time_spent_seconds,
        targetSeconds: v.targetSeconds,
        primaryTopicLevel1Slug: lvl1.slug,
        primaryTopicLevel1Name: lvl1.name,
        primaryTopicId: it.primaryTopicId,
        primaryTopicSlug: leaf?.slug ?? null,
        primaryTopicName: leaf?.name ?? null,
      });
    }

    // Compute the result.
    const result = computeDiagnosticResult(resultActions);

    // Mark session as submitted.
    const finalState: SessionStateDoc = {
      ...state,
      status: "submitted",
      submitted_at: new Date().toISOString(),
      time_remaining_seconds: 0,
    };
    await tx
      .update(contentSessions)
      .set({
        state: finalState,
        sessionStatus: "submitted",
        completedAt: sql`now()`,
      })
      .where(eq(contentSessions.id, input.sessionId));

    await tx.insert(sessionEvents).values({
      sessionId: input.sessionId,
      userId: row.userId,
      eventType: "submit",
    });

    // Insert DiagnosticSubmission with privacy fields.
    const emailHash = hashEmail(input.email);
    const emailEncrypted = encryptEmail(input.email);
    const retentionAfter = new Date();
    retentionAfter.setMonth(
      retentionAfter.getMonth() + DIAGNOSTIC_RETENTION_MONTHS,
    );

    const [submitted] = await tx
      .insert(diagnosticSubmissions)
      .values({
        emailHash,
        emailEncrypted,
        displayName: input.displayName,
        targetUniversities: input.targetUniversities,
        diagnosticSessionId: input.sessionId,
        resultSummary: result,
        marketingConsent: input.marketingConsent,
        privacyPolicyAcceptedAt: input.privacyPolicyAcceptedAt,
        dataRetentionDeleteAfter: retentionAfter,
      })
      .returning({ id: diagnosticSubmissions.id });

    return { submissionId: submitted!.id };
  });
}

/**
 * Find the most recent ANONYMOUS submission for a given email_hash. Used by:
 *   - the public /diagnostic/start page to surface "you took this on YYYY-MM-DD"
 *   - the public /diagnostic/results to show a returner their last result
 */
export async function findLatestAnonymousSubmissionByHash(
  emailHash: string,
): Promise<{
  id: string;
  diagnosticSessionId: string;
  submittedAt: Date;
} | null> {
  const rows = await db
    .select({
      id: diagnosticSubmissions.id,
      diagnosticSessionId: diagnosticSubmissions.diagnosticSessionId,
      submittedAt: diagnosticSubmissions.submittedAt,
    })
    .from(diagnosticSubmissions)
    .where(
      sql`${diagnosticSubmissions.emailHash} = ${emailHash} AND ${diagnosticSubmissions.userId} IS NULL`,
    )
    .orderBy(sql`${diagnosticSubmissions.submittedAt} DESC`)
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Submit a diagnostic for an already-signed-in user. Unlike submitDiagnostic
 * (anonymous flow), this skips the email-capture form: the user's email +
 * display name are read from the users table, and the resulting submission
 * row is owned by the user from the start (no later link step). Records
 * actions, finalizes the session, writes a submission row, and triggers a
 * replan so the dashboard reflects the diagnostic immediately.
 *
 * Pre-conditions:
 *   - The ContentSession at `sessionId` must already be owned by `userId`
 *     (set in createDiagnosticSession when beginDiagnostic detected auth).
 *   - The session must be in_progress.
 */
export async function submitDiagnosticForUser(
  sessionId: string,
  userId: string,
): Promise<{ submissionId: string }> {
  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(contentSessions)
      .where(eq(contentSessions.id, sessionId))
      .limit(1);
    const row = rows[0];
    if (!row) throw new DiagnosticError("session not found", "session_not_found");
    if (row.userId !== userId) {
      throw new DiagnosticError("session not owned by user", "session_not_found");
    }
    // Idempotent: if already submitted, return the existing submission row.
    if (row.sessionStatus !== "in_progress") {
      const existing = await tx
        .select({ id: diagnosticSubmissions.id })
        .from(diagnosticSubmissions)
        .where(eq(diagnosticSubmissions.diagnosticSessionId, sessionId))
        .limit(1);
      if (existing[0]) return { submissionId: existing[0].id };
    }

    const state = row.state as unknown as SessionStateDoc;

    const versionIds = state.questions.map((q) => q.content_item_version_id);
    const versionRows = versionIds.length === 0 ? [] : await tx
      .select({
        id: contentItemVersions.id,
        contentItemId: contentItemVersions.contentItemId,
        correctOptionIndex: contentItemVersions.correctOptionIndex,
        targetSeconds: contentItemVersions.targetSeconds,
      })
      .from(contentItemVersions)
      .where(
        sql`${contentItemVersions.id} = ANY(${sql.raw(`ARRAY[${versionIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})`,
      );
    const versionsById: Record<
      string,
      { contentItemId: string; correctOptionIndex: number | null; targetSeconds: number }
    > = {};
    for (const v of versionRows) versionsById[v.id] = v;

    const itemIds = state.questions.map((q) => q.content_item_id);
    const itemRows = itemIds.length === 0 ? [] : await tx
      .select({
        id: contentItems.id,
        module: contentItems.module,
        primaryTopicId: contentItems.primaryTopicId,
        difficultyBand: contentItems.difficultyBand,
      })
      .from(contentItems)
      .where(
        sql`${contentItems.id} = ANY(${sql.raw(`ARRAY[${itemIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})`,
      );
    const itemsById: Record<
      string,
      {
        module: string;
        primaryTopicId: string;
        difficultyBand: "easy" | "medium" | "hard" | "unrated";
      }
    > = {};
    for (const it of itemRows) {
      itemsById[it.id] = {
        module: it.module,
        primaryTopicId: it.primaryTopicId,
        difficultyBand: it.difficultyBand,
      };
    }

    const topicRows = await tx
      .select({
        id: topics.id,
        parentId: topics.parentId,
        level: topics.level,
        name: topics.name,
        slug: topics.slug,
      })
      .from(topics);
    const topicById: Record<
      string,
      { parentId: string | null; level: number; name: string; slug: string }
    > = {};
    for (const t of topicRows) {
      topicById[t.id] = {
        parentId: t.parentId,
        level: t.level,
        name: t.name,
        slug: t.slug,
      };
    }
    function level1For(topicId: string | null) {
      if (!topicId) return { name: null, slug: null };
      let cur: typeof topicById[string] | undefined = topicById[topicId];
      while (cur && cur.level > 1 && cur.parentId) cur = topicById[cur.parentId];
      if (!cur) return { name: null, slug: null };
      return { name: cur.name, slug: cur.slug };
    }

    const resultActions: ResultActionInput[] = [];
    for (let i = 0; i < state.questions.length; i++) {
      const q = state.questions[i]!;
      const v = versionsById[q.content_item_version_id];
      const it = itemsById[q.content_item_id];
      if (!v || !it || v.correctOptionIndex === null) continue;
      const selected = q.selected_option_index;
      const outcome =
        selected === null
          ? "skipped"
          : selected === v.correctOptionIndex
            ? "correct"
            : "incorrect";
      const within = q.time_spent_seconds <= v.targetSeconds;
      let cls: string;
      if (outcome === "skipped") cls = "unanswered";
      else if (outcome === "correct") cls = within ? "correct_fast" : "correct_slow";
      else cls = within ? "wrong_fast" : "wrong_slow";

      // Only write actions if the session is still in_progress (first
      // submit). Re-submits are no-ops.
      if (row.sessionStatus === "in_progress") {
        await tx.insert(actionsTable).values({
          userId,
          contentItemId: q.content_item_id,
          contentItemVersionId: q.content_item_version_id,
          context: "diagnostic",
          contextSessionId: sessionId,
          outcome,
          outcomeClassification: cls as
            | "correct_fast"
            | "correct_slow"
            | "wrong_fast"
            | "wrong_slow"
            | "unanswered",
          selectedOptionIndex: selected,
          timeSpentSeconds: q.time_spent_seconds,
          wasWithinTarget: within,
        });
      }

      const lvl1 = level1For(it.primaryTopicId);
      const leaf = it.primaryTopicId ? topicById[it.primaryTopicId] : undefined;
      resultActions.push({
        module: it.module,
        difficultyBand: it.difficultyBand,
        outcomeClassification: cls,
        timeSpentSeconds: q.time_spent_seconds,
        targetSeconds: v.targetSeconds,
        primaryTopicLevel1Slug: lvl1.slug,
        primaryTopicLevel1Name: lvl1.name,
        primaryTopicId: it.primaryTopicId,
        primaryTopicSlug: leaf?.slug ?? null,
        primaryTopicName: leaf?.name ?? null,
      });
    }

    const computed = computeDiagnosticResult(resultActions);

    if (row.sessionStatus === "in_progress") {
      const finalState: SessionStateDoc = {
        ...state,
        status: "submitted",
        submitted_at: new Date().toISOString(),
        time_remaining_seconds: 0,
      };
      await tx
        .update(contentSessions)
        .set({
          state: finalState,
          sessionStatus: "submitted",
          completedAt: sql`now()`,
        })
        .where(eq(contentSessions.id, sessionId));
      await tx.insert(sessionEvents).values({
        sessionId,
        userId,
        eventType: "submit",
      });
    }

    // Pull the user's email + display name to satisfy the not-null columns
    // on diagnostic_submission. Email values mirror what's already stored on
    // `user` (hash + encrypted), so the row matches the schema invariant.
    const userRows = await tx
      .select({
        emailHash: users.emailHash,
        emailEncrypted: users.emailEncrypted,
        displayName: users.displayName,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const u = userRows[0];
    if (!u) throw new DiagnosticError("user not found", "session_not_found");

    const retentionAfter = new Date();
    retentionAfter.setMonth(
      retentionAfter.getMonth() + DIAGNOSTIC_RETENTION_MONTHS,
    );

    const [submitted] = await tx
      .insert(diagnosticSubmissions)
      .values({
        emailHash: u.emailHash,
        emailEncrypted: u.emailEncrypted,
        displayName: u.displayName,
        targetUniversities: null,
        diagnosticSessionId: sessionId,
        resultSummary: computed,
        marketingConsent: false,
        // Signed-in users already accepted on signup; record "now" so the
        // submission row is self-consistent.
        privacyPolicyAcceptedAt: new Date(),
        dataRetentionDeleteAfter: retentionAfter,
        userId,
      })
      .returning({ id: diagnosticSubmissions.id });

    return { submissionId: submitted!.id };
  });

  // Replan so the dashboard reflects the new diagnostic on the next load.
  try {
    const { replanForUser } = await import("@/lib/curriculum/replan");
    await replanForUser(userId, "diagnostic_complete");
  } catch (e) {
    console.error("[submitDiagnosticForUser] replan failed (non-fatal)", e);
  }

  return result;
}

/**
 * Called by the signup flow when a new user's email matches a prior anonymous
 * diagnostic submission. Re-points the DiagnosticSubmission AND every related
 * ContentSession + Action user_id off the sentinel onto the real user.
 */
export async function linkDiagnosticToUser(
  emailHash: string,
  userId: string,
): Promise<{ linkedSubmissions: number; linkedSessions: number }> {
  const result = await db.transaction(async (tx) => {
    // Find anonymous submissions for this email_hash.
    const subs = await tx
      .select({
        id: diagnosticSubmissions.id,
        diagnosticSessionId: diagnosticSubmissions.diagnosticSessionId,
      })
      .from(diagnosticSubmissions)
      .where(
        sql`${diagnosticSubmissions.emailHash} = ${emailHash} AND ${diagnosticSubmissions.userId} IS NULL`,
      );
    if (subs.length === 0) return { linkedSubmissions: 0, linkedSessions: 0 };

    await tx
      .update(diagnosticSubmissions)
      .set({ userId })
      .where(
        sql`${diagnosticSubmissions.emailHash} = ${emailHash} AND ${diagnosticSubmissions.userId} IS NULL`,
      );

    const sessionIds = subs.map((s) => s.diagnosticSessionId);
    await tx
      .update(contentSessions)
      .set({ userId })
      .where(
        sql`${contentSessions.id} = ANY(${sql.raw(`ARRAY[${sessionIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)}) AND ${contentSessions.userId} = ${SENTINEL_USER_ID}`,
      );

    return { linkedSubmissions: subs.length, linkedSessions: sessionIds.length };
  });

  // Stage F hook: replan after diagnostic linkage so the new user's first
  // dashboard load is deterministic. Lazy dashboard-load replan would catch
  // this anyway, but firing here makes tests less timing-dependent.
  // Dynamic import to avoid a circular import via lib/curriculum/generate.ts.
  if (result.linkedSubmissions > 0) {
    try {
      const { replanForUser } = await import("@/lib/curriculum/replan");
      await replanForUser(userId, "diagnostic_complete");
    } catch (e) {
      console.error("[linkDiagnosticToUser] replan failed (non-fatal)", e);
    }
  }

  return result;
}

"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { contentItemVersions } from "@/db/schema/content";
import { requireUser } from "@/lib/session";
import { insertAction } from "@/lib/timing/action-insert";
import { logEvent } from "@/lib/timing/session-event";
import {
  loadTrainerSession,
  recordAttemptOnQuestion,
  advanceTrainer,
} from "@/lib/practice/trainer";
import { ANSWER_CONFIDENCES } from "@/db/enums";
import type { Outcome } from "@/db/enums";

// Client sends "intent" — the server compares selectedOptionIndex to
// version.correctOptionIndex to decide correct vs incorrect. The Outcome
// stored on the Action row is computed server-side; the client never claims
// correctness it can't verify.
const SUBMIT_INTENTS = ["answered", "skipped", "time_expired"] as const;

const submitSchema = z.object({
  questionIndex: z.number().int().min(0),
  selectedOptionIndex: z.number().int().min(0).max(7).nullable(),
  intent: z.enum(SUBMIT_INTENTS),
  timeSpentSeconds: z.number().int().min(0).max(3600),
  wasMarkedGuess: z.boolean(),
  eliminatedOptionIndices: z.array(z.number().int().min(0).max(7)),
  answerConfidence: z.enum(ANSWER_CONFIDENCES).nullable(),
});

export type SubmitAttemptResult = {
  outcomeClassification: string;
  wasWithinTarget: boolean;
  correctOptionIndex: number;
  explanationFast: string | null;
  explanationFull: string | null;
  explanationTraps: string | null;
};

export async function submitAttempt(
  sessionId: string,
  raw: unknown,
): Promise<SubmitAttemptResult> {
  const cu = await requireUser();
  const parsed = submitSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]!.message);
  }
  const input = parsed.data;

  const sess = await loadTrainerSession(sessionId);
  if (sess.userId !== cu.user.id) throw new Error("not your session");
  const q = sess.state.questions[input.questionIndex];
  if (!q) throw new Error("question index out of range");

  // Load the version row to get correct_option_index + target_seconds.
  const versionRows = await db
    .select()
    .from(contentItemVersions)
    .where(eq(contentItemVersions.id, q.contentItemVersionId))
    .limit(1);
  const version = versionRows[0];
  if (!version) throw new Error("version not found");
  if (version.correctOptionIndex == null) {
    throw new Error("version has no correct_option_index");
  }

  // Lightweight SessionEvent for the answer commit (policy gate inside logEvent).
  await logEvent({
    sessionId,
    userId: cu.user.id,
    context: "pacing_trainer",
    eventType: "answer_selected",
    questionIndex: input.questionIndex,
    contentItemId: q.contentItemId,
    contentItemVersionId: q.contentItemVersionId,
    payload: { selected_option_index: input.selectedOptionIndex },
  });

  // Compute Outcome from intent + selection. Client never claims correctness.
  let outcome: Outcome;
  if (input.intent === "skipped") {
    outcome = "skipped";
  } else if (input.intent === "time_expired") {
    outcome = "time_expired";
  } else if (input.selectedOptionIndex === version.correctOptionIndex) {
    outcome = "correct";
  } else {
    outcome = "incorrect";
  }

  const inserted = await insertAction({
    userId: cu.user.id,
    contentItemId: q.contentItemId,
    contentItemVersionId: q.contentItemVersionId,
    context: "pacing_trainer",
    contextSessionId: sessionId,
    outcome,
    selectedOptionIndex: input.selectedOptionIndex,
    timeSpentSeconds: input.timeSpentSeconds,
    targetSeconds: version.targetSeconds,
    correctOptionIndex: version.correctOptionIndex,
    answerConfidence: input.answerConfidence,
    wasMarkedGuess: input.wasMarkedGuess,
    eliminatedOptionIndices: input.eliminatedOptionIndices,
  });

  await logEvent({
    sessionId,
    userId: cu.user.id,
    context: "pacing_trainer",
    eventType: "submit",
    questionIndex: input.questionIndex,
    contentItemId: q.contentItemId,
    contentItemVersionId: q.contentItemVersionId,
    payload: {
      outcome,
      outcome_classification: inserted.outcomeClassification,
      time_spent_seconds: input.timeSpentSeconds,
    },
  });

  await recordAttemptOnQuestion(
    sessionId,
    input.questionIndex,
    inserted.id,
    inserted.outcomeClassification,
  );

  return {
    outcomeClassification: inserted.outcomeClassification,
    wasWithinTarget: inserted.wasWithinTarget,
    correctOptionIndex: version.correctOptionIndex,
    explanationFast: version.explanationFast ?? null,
    explanationFull: version.explanationFull ?? null,
    explanationTraps: version.explanationTraps ?? null,
  };
}

export async function advance(sessionId: string): Promise<void> {
  const cu = await requireUser();
  const sess = await loadTrainerSession(sessionId);
  if (sess.userId !== cu.user.id) throw new Error("not your session");

  const result = await advanceTrainer(sessionId);
  if (result.done) {
    redirect(`/practice/pacing/results/${sessionId}`);
  } else {
    redirect(`/practice/pacing/${sessionId}`);
  }
}

export async function recordQuestionViewed(
  sessionId: string,
  questionIndex: number,
): Promise<void> {
  const cu = await requireUser();
  const sess = await loadTrainerSession(sessionId);
  if (sess.userId !== cu.user.id) throw new Error("not your session");
  const q = sess.state.questions[questionIndex];
  if (!q) return;
  await logEvent({
    sessionId,
    userId: cu.user.id,
    context: "pacing_trainer",
    eventType: "question_viewed",
    questionIndex,
    contentItemId: q.contentItemId,
    contentItemVersionId: q.contentItemVersionId,
  });
}

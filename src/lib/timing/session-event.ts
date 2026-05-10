// Server: write SessionEvent rows respecting the §2.13 logging policy.
// - Mock + diagnostic contexts: full logging (every event_type allowed).
// - Practice + drill + pacing_trainer contexts: lightweight — only
//   question_viewed, answer_selected, submit get persisted; everything
//   else is silently no-opped.
import { db } from "@/db";
import { sessionEvents } from "@/db/schema/sessions";
import type { SessionContext } from "@/db/enums";

const FULL_CONTEXTS: ReadonlySet<SessionContext> = new Set(["mock", "diagnostic"]);

const LIGHT_EVENT_TYPES = new Set<string>([
  "question_viewed",
  "answer_selected",
  "submit",
]);

export type LogEventInput = {
  sessionId: string;
  userId: string;
  context: SessionContext;
  eventType:
    | "question_viewed" | "answer_selected" | "answer_changed"
    | "option_eliminated" | "option_eliminated_undone"
    | "question_flagged" | "question_unflagged"
    | "navigation_next" | "navigation_previous" | "navigation_jump"
    | "pause" | "resume" | "submit" | "expire" | "abandon";
  questionIndex: number | null;
  contentItemId: string | null;
  contentItemVersionId: string | null;
  payload?: Record<string, unknown>;
};

export function shouldLog(
  context: SessionContext,
  eventType: LogEventInput["eventType"],
): boolean {
  if (FULL_CONTEXTS.has(context)) return true;
  return LIGHT_EVENT_TYPES.has(eventType);
}

export async function logEvent(input: LogEventInput): Promise<void> {
  if (!shouldLog(input.context, input.eventType)) return;
  await db.insert(sessionEvents).values({
    sessionId: input.sessionId,
    userId: input.userId,
    eventType: input.eventType,
    questionIndex: input.questionIndex,
    contentItemId: input.contentItemId,
    contentItemVersionId: input.contentItemVersionId,
    payload: input.payload ?? {},
  });
}

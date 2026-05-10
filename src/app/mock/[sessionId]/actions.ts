"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import {
  recordTransition,
  submitMock,
  loadMockSession,
  MockError,
  type RecordTransitionResult,
  type SubmitMockResult,
} from "@/lib/mock/mock-session";
import type { MockTransition } from "@/lib/mock/mock-state";

export async function transitionAction(
  sessionId: string,
  transition: MockTransition,
): Promise<RecordTransitionResult> {
  const cu = await requireUser();
  return await recordTransition(sessionId, cu.user.id, transition);
}

export async function submitMockAction(
  sessionId: string,
  confirmedBlanks: boolean,
): Promise<SubmitMockResult> {
  const cu = await requireUser();
  const r = await submitMock(sessionId, cu.user.id, confirmedBlanks);
  if (r.status === "submitted" || r.status === "expired") {
    redirect(`/mock/results/${sessionId}`);
  }
  return r;
}

export async function refreshState(sessionId: string) {
  const cu = await requireUser();
  const loaded = await loadMockSession(sessionId);
  if (loaded.userId !== cu.user.id) throw new MockError("session not yours", "session_not_found");
  return loaded.state;
}

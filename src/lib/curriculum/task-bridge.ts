// Task → session bridge.
//
// When a student clicks "Start" on a task, we:
//   1. Validate ownership + status='pending' + prerequisites all completed.
//   2. Create the appropriate ContentSession via Stage D/E helpers.
//   3. Update the task: status='in_progress', completedSessionId = <new id>.
//   4. Return the redirect target.
//
// When a session completes (mock submit/expire, pacing-trainer advance past
// the last question), the existing finalize code calls
// `markTaskCompletedFromSession(sessionId)` — idempotent no-op when no task
// is linked to that session.
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { curriculumTasks } from "@/db/schema/curriculum";
import type { Module } from "@/db/enums";
import { createTrainerSession } from "@/lib/practice/trainer";
import { createMockSession } from "@/lib/mock/mock-session";

export class TaskBridgeError extends Error {
  constructor(
    message: string,
    public readonly reason:
      | "task_not_found"
      | "not_yours"
      | "wrong_status"
      | "prerequisites_pending"
      | "unsupported_task_type",
  ) {
    super(message);
    this.name = "TaskBridgeError";
  }
}

export type StartTaskResult = {
  redirectTo: string;
  sessionId: string | null; // null for diagnostic and rest tasks
};

async function arePrerequisitesComplete(
  userId: string,
  prereqIds: string[],
): Promise<boolean> {
  if (prereqIds.length === 0) return true;
  const rows = await db.execute(sql`
    SELECT count(*)::int AS n
      FROM curriculum_task
     WHERE user_id = ${userId}
       AND id = ANY(${sql.raw(`ARRAY[${prereqIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})
       AND status = 'completed'
  `);
  return Number(rows.rows[0]?.n ?? 0) === prereqIds.length;
}

export async function startTask(
  taskId: string,
  userId: string,
): Promise<StartTaskResult> {
  const rows = await db
    .select()
    .from(curriculumTasks)
    .where(eq(curriculumTasks.id, taskId))
    .limit(1);
  const row = rows[0];
  if (!row) throw new TaskBridgeError("task not found", "task_not_found");
  if (row.userId !== userId) throw new TaskBridgeError("not yours", "not_yours");
  if (row.status !== "pending")
    throw new TaskBridgeError(`task is ${row.status}`, "wrong_status");
  if (!(await arePrerequisitesComplete(userId, row.prerequisiteTaskIds))) {
    throw new TaskBridgeError("prerequisites not complete", "prerequisites_pending");
  }

  const cf = row.contentFilter;

  switch (row.taskType) {
    case "diagnostic":
      // Anonymous flow — no session bridge.
      await db
        .update(curriculumTasks)
        .set({ status: "in_progress" })
        .where(eq(curriculumTasks.id, taskId));
      return { redirectTo: "/diagnostic/start", sessionId: null };

    case "rest":
      await db
        .update(curriculumTasks)
        .set({ status: "completed", completedAt: sql`now()` })
        .where(eq(curriculumTasks.id, taskId));
      return { redirectTo: "/dashboard", sessionId: null };

    case "practice_set": {
      const module = cf.modules?.[0] as Module | undefined;
      if (!module)
        throw new TaskBridgeError(
          "practice_set task has no module",
          "unsupported_task_type",
        );
      const r = await createTrainerSession(userId, module, cf.count);
      await db
        .update(curriculumTasks)
        .set({
          status: "in_progress",
          completedSessionId: r.sessionId,
        })
        .where(eq(curriculumTasks.id, taskId));
      return {
        redirectTo: `/practice/pacing/${r.sessionId}`,
        sessionId: r.sessionId,
      };
    }

    case "mock": {
      const module = cf.modules?.[0] as Module | undefined;
      if (!module)
        throw new TaskBridgeError(
          "mock task has no module",
          "unsupported_task_type",
        );
      const r = await createMockSession(userId, module);
      await db
        .update(curriculumTasks)
        .set({
          status: "in_progress",
          completedSessionId: r.sessionId,
        })
        .where(eq(curriculumTasks.id, taskId));
      return {
        redirectTo: `/mock/${r.sessionId}`,
        sessionId: r.sessionId,
      };
    }

    case "review": {
      // Review = small trainer session against the topic's items. We piggy-back
      // the trainer's per-module selector by mapping the topic back to its
      // module. The exclude-recent filter is dropped (the whole point of
      // review is to re-attempt items you got wrong).
      const topicId = cf.topic_ids?.[0];
      if (!topicId)
        throw new TaskBridgeError(
          "review task has no topic_id",
          "unsupported_task_type",
        );
      // Look up the topic's module to drive the trainer.
      const t = await db.execute(sql`
        SELECT module::text AS module FROM topic WHERE id = ${topicId}
      `);
      const module = (t.rows[0]?.module ?? "m1") as Module;
      const r = await createTrainerSession(userId, module, cf.count);
      await db
        .update(curriculumTasks)
        .set({
          status: "in_progress",
          completedSessionId: r.sessionId,
        })
        .where(eq(curriculumTasks.id, taskId));
      return {
        redirectTo: `/practice/pacing/${r.sessionId}`,
        sessionId: r.sessionId,
      };
    }

    default:
      throw new TaskBridgeError(
        `unsupported task_type ${row.taskType}`,
        "unsupported_task_type",
      );
  }
}

/**
 * Called by Stage D/E session-finalize code after a mock submit/expire or
 * pacing-trainer advance-past-last. Idempotent: no-op when no task is
 * linked to this session.
 */
export async function markTaskCompletedFromSession(
  sessionId: string,
): Promise<void> {
  await db
    .update(curriculumTasks)
    .set({ status: "completed", completedAt: sql`now()` })
    .where(
      sql`${curriculumTasks.completedSessionId} = ${sessionId} AND ${curriculumTasks.status} = 'in_progress'`,
    );
}

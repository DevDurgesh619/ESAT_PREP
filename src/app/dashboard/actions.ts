"use server";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { startTask, TaskBridgeError } from "@/lib/curriculum/task-bridge";

export async function startTaskAction(formData: FormData): Promise<void> {
  const cu = await requireUser();
  const taskId = String(formData.get("task_id") ?? "");
  if (!taskId) throw new Error("missing task_id");
  try {
    const r = await startTask(taskId, cu.user.id);
    redirect(r.redirectTo);
  } catch (e) {
    if (e instanceof TaskBridgeError) {
      // Surface a friendly redirect back to dashboard with a query param;
      // the dashboard reads it for an inline error banner if we want one later.
      redirect(`/dashboard?task_error=${encodeURIComponent(e.reason)}`);
    }
    throw e;
  }
}

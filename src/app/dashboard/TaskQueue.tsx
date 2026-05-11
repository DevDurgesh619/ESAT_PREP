import { startTaskAction } from "./actions";

const MODULE_LABEL: Record<string, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

const TASK_LABEL: Record<string, string> = {
  practice_set: "Practice set",
  mock: "Mock",
  diagnostic: "Free diagnostic",
  review: "Review block",
  rest: "Rest day",
  lesson: "Lesson",
  drill_block: "Drill block",
};

const JEE_BADGE: Record<"full" | "partial" | "none" | "na", { label: string; color: string } | null> =
  {
    full: { label: "JEE-overlapping — light review", color: "bg-amber-100 text-amber-900" },
    partial: { label: "JEE-overlapping — light review", color: "bg-amber-100 text-amber-900" },
    none: { label: "ESAT-specific — focus here", color: "bg-blue-100 text-blue-900" },
    na: null,
  };

export type DashboardTask = {
  id: string;
  taskType: string;
  module: string | null;
  priorityWeight: number;
  estimatedDurationMinutes: number;
  blocked: boolean;
  jeeOverlapModal: "full" | "partial" | "none" | "na";
};

export function TaskQueue({
  tasks,
  showJeeBadges,
}: {
  tasks: DashboardTask[];
  showJeeBadges: boolean;
}) {
  if (tasks.length === 0) {
    return (
      <section className="rounded border border-gray-300 bg-white p-4 text-sm" data-testid="task-queue">
        <p className="text-gray-600">No tasks queued. Take a session and we&rsquo;ll line up the next one.</p>
      </section>
    );
  }
  return (
    <section data-testid="task-queue" className="space-y-2">
      <h3 className="text-sm font-medium">Up next</h3>
      {tasks.map((t) => {
        const label =
          t.module && t.taskType !== "diagnostic" && t.taskType !== "rest"
            ? `${TASK_LABEL[t.taskType] ?? t.taskType} — ${MODULE_LABEL[t.module] ?? t.module}`
            : (TASK_LABEL[t.taskType] ?? t.taskType);
        const badge = showJeeBadges ? JEE_BADGE[t.jeeOverlapModal] : null;
        return (
          <div
            key={t.id}
            data-testid={`task-${t.id}`}
            data-task-type={t.taskType}
            data-blocked={t.blocked ? "true" : "false"}
            className="flex flex-wrap items-center gap-3 rounded border border-gray-300 bg-white p-3 text-sm"
          >
            <div className="flex-1">
              <div className="font-medium">{label}</div>
              <div className="text-xs text-gray-600">
                {t.estimatedDurationMinutes} min · priority {t.priorityWeight.toFixed(2)}
                {t.blocked && " · blocked"}
              </div>
              {badge && (
                <span
                  data-testid={`task-${t.id}-jee-badge`}
                  className={`mt-1 inline-block rounded px-1.5 py-0.5 text-xs ${badge.color}`}
                >
                  {badge.label}
                </span>
              )}
            </div>
            <form action={startTaskAction}>
              <input type="hidden" name="task_id" value={t.id} />
              <button
                type="submit"
                disabled={t.blocked}
                className="rounded bg-black px-3 py-1.5 text-sm text-white disabled:opacity-50"
                data-testid={`task-${t.id}-start`}
              >
                Start
              </button>
            </form>
          </div>
        );
      })}
    </section>
  );
}

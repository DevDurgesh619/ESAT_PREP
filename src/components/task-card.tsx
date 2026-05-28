import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MODULE_LABELS } from "@/components/modules";
import { startTaskAction } from "@/app/dashboard/actions";

export type DashboardTask = {
  id: string;
  taskType: string;
  module: string | null;
  priorityWeight: number;
  estimatedDurationMinutes: number;
  blocked: boolean;
  jeeOverlapModal: "full" | "partial" | "none" | "na";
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

// Spec/Stage F canonical JEE-overlap badge wording — preserved verbatim.
const JEE_BADGE: Record<
  "full" | "partial" | "none" | "na",
  { label: string; className: string } | null
> = {
  full: {
    label: "JEE-overlapping — light review",
    className: "bg-warning-soft text-warning border-warning-border",
  },
  partial: {
    label: "JEE-overlapping — light review",
    className: "bg-warning-soft text-warning border-warning-border",
  },
  none: {
    label: "ESAT-specific — focus here",
    className: "bg-brand-500/10 text-brand-300 border-brand-500/30",
  },
  na: null,
};

type TaskCardProps = {
  task: DashboardTask;
  showJeeBadge: boolean;
};

export function TaskCard({ task, showJeeBadge }: TaskCardProps) {
  const moduleName = task.module
    ? (MODULE_LABELS[task.module as keyof typeof MODULE_LABELS] ?? task.module)
    : null;
  const showModule = moduleName && task.taskType !== "diagnostic" && task.taskType !== "rest";
  const heading = showModule
    ? `${TASK_LABEL[task.taskType] ?? task.taskType} — ${moduleName}`
    : (TASK_LABEL[task.taskType] ?? task.taskType);
  const badge = showJeeBadge ? JEE_BADGE[task.jeeOverlapModal] : null;

  return (
    <Card
      data-testid={`task-${task.id}`}
      data-task-type={task.taskType}
      data-blocked={task.blocked ? "true" : "false"}
      className="gap-0"
    >
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:py-5">
        <div className="flex-1">
          <p className="text-base font-semibold text-text">{heading}</p>
          <p className="mt-0.5 text-xs text-text-muted">
            <span className="tabular-nums">{task.estimatedDurationMinutes}</span> min
            <span className="mx-1.5 text-text-subtle">·</span>
            priority <span className="tabular-nums">{task.priorityWeight.toFixed(2)}</span>
            {task.blocked ? (
              <>
                <span className="mx-1.5 text-text-subtle">·</span>
                <span className="font-medium text-warning">blocked</span>
              </>
            ) : null}
          </p>
          {badge ? (
            <span
              data-testid={`task-${task.id}-jee-badge`}
              className={cn(
                "mt-2 inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
                badge.className,
              )}
            >
              {badge.label}
            </span>
          ) : null}
        </div>
        <form action={startTaskAction} className="sm:shrink-0">
          <input type="hidden" name="task_id" value={task.id} />
          <Button
            type="submit"
            disabled={task.blocked}
            data-testid={`task-${task.id}-start`}
            className="w-full sm:w-auto"
          >
            Start
          </Button>
        </form>
      </div>
    </Card>
  );
}

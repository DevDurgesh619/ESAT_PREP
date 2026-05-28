import { TaskCard, type DashboardTask } from "@/components/task-card";
import { EmptyState } from "@/components/empty-state";
import { Sparkles } from "lucide-react";

export type { DashboardTask };

export function TaskQueue({
  tasks,
  showJeeBadges,
}: {
  tasks: DashboardTask[];
  showJeeBadges: boolean;
}) {
  if (tasks.length === 0) {
    return (
      <section data-testid="task-queue">
        <EmptyState
          icon={<Sparkles className="size-6" />}
          title="No tasks queued"
          body="Take a session and we’ll line up the next one."
        />
      </section>
    );
  }
  return (
    <section data-testid="task-queue" className="space-y-3">
      {tasks.map((t) => (
        <TaskCard key={t.id} task={t} showJeeBadge={showJeeBadges} />
      ))}
    </section>
  );
}

import { BookOpen } from "lucide-react";
import { Card } from "@/components/ui/card";
import { MODULE_LABELS } from "@/components/modules";
import type { FocusTopic } from "@/lib/readiness/focus-topics";

export function JeeFocusPanel({ topics }: { topics: FocusTopic[] }) {
  if (topics.length === 0) return null;
  return (
    <Card
      data-testid="jee-focus-panel"
      className="gap-0 border-warning-border bg-warning-soft/40"
    >
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <h3 className="text-sm font-semibold text-warning">
          Focus areas your JEE prep doesn’t cover
        </h3>
        <ul className="mt-3 space-y-1.5">
          {topics.map((t) => (
            <li
              key={t.topicId}
              data-testid={`jee-focus-${t.slug}`}
              className="flex items-center gap-2 text-sm"
            >
              <BookOpen className="size-3.5 shrink-0 text-warning" aria-hidden="true" />
              <span className="font-medium text-text">{t.name}</span>
              <span className="text-xs text-text-muted">
                ({MODULE_LABELS[t.module] ?? t.module})
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

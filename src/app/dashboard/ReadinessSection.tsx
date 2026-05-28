import { ReadinessCard } from "@/components/readiness-card";
import { EmptyState } from "@/components/empty-state";
import { BarChart3 } from "lucide-react";
import type { ReadinessResult } from "@/lib/readiness/compute-readiness";

const TARGET_DEFAULT = 7.0;

export function ReadinessSection({
  readiness,
  target = TARGET_DEFAULT,
}: {
  readiness: ReadinessResult[];
  target?: number;
}) {
  if (readiness.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="size-6" />}
        title="No target modules configured yet"
        body="Complete onboarding so we can begin estimating your readiness."
      />
    );
  }
  return (
    <section
      className="grid gap-3 sm:grid-cols-2"
      data-testid="readiness-section"
      aria-label="Per-module readiness"
    >
      {readiness.map((r) => (
        <ReadinessCard key={r.module} result={r} target={target} />
      ))}
    </section>
  );
}

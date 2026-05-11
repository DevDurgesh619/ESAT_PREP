import { formatModuleRangeCopy } from "@/lib/diagnostic/compute-result";
import type { ReadinessResult } from "@/lib/readiness/compute-readiness";

const MODULE_LABEL: Record<string, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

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
      <section className="rounded border border-gray-300 bg-white p-4 text-sm">
        <p className="text-gray-600">No target modules configured yet.</p>
      </section>
    );
  }
  return (
    <section
      className="space-y-2"
      data-testid="readiness-section"
      aria-label="Per-module readiness"
    >
      {readiness.map((r) => {
        const label = MODULE_LABEL[r.module] ?? r.module;
        if (r.range === null || r.confidence === null) {
          return (
            <p
              key={r.module}
              data-testid={`readiness-${r.module}`}
              data-state="no-data"
              className="rounded border border-gray-300 bg-white p-3 text-sm"
            >
              <strong>{label}:</strong> No data yet — take the diagnostic or a
              pacing trainer session to get an estimate.
            </p>
          );
        }
        return (
          <p
            key={r.module}
            data-testid={`readiness-${r.module}`}
            data-state="has-data"
            data-sample-size={r.sampleSize}
            data-confidence={r.confidence}
            className="rounded border border-gray-300 bg-white p-3 text-sm"
          >
            <strong>{label}:</strong>{" "}
            {formatModuleRangeCopy(r.module, r.sampleSize, r.range, r.confidence)}{" "}
            <span className="text-gray-600">Target: {target.toFixed(1)}+</span>
          </p>
        );
      })}
    </section>
  );
}

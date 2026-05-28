import { Card, CardContent } from "@/components/ui/card";
import { ReadinessRangeBar } from "@/components/readiness-range-bar";
import { MODULE_LABELS } from "@/components/modules";
import { formatModuleRangeCopy } from "@/lib/diagnostic/compute-result";
import type { ReadinessResult } from "@/lib/readiness/compute-readiness";
import type { ReadinessProjection } from "@/lib/readiness/project-readiness";

const TARGET_DEFAULT = 7.0;

function projectionCopy(p: ReadinessProjection): {
  text: string;
  tone: "neutral" | "positive" | "warning";
} {
  if (p.status === "at_target") {
    return { text: `Already at the ${p.weekTarget.toFixed(1)} target.`, tone: "positive" };
  }
  if (p.status === "on_track" && p.readyInWeeks !== null) {
    const wk = p.readyInWeeks;
    return {
      text: `On pace for ${p.weekTarget.toFixed(1)} in ~${wk} ${wk === 1 ? "week" : "weeks"}.`,
      tone: "positive",
    };
  }
  return {
    text: `Current pace won't reach ${p.weekTarget.toFixed(1)} within 12 weeks — more focused practice will help.`,
    tone: "warning",
  };
}

type ReadinessCardProps = {
  result: ReadinessResult;
  target?: number;
};

export function ReadinessCard({ result, target = TARGET_DEFAULT }: ReadinessCardProps) {
  const moduleName = MODULE_LABELS[result.module] ?? result.module;
  const hasData = result.range !== null && result.confidence !== null;
  const projection = result.projection ?? null;
  const projectionDisplay = projection ? projectionCopy(projection) : null;

  return (
    <Card
      data-testid={`readiness-${result.module}`}
      data-state={hasData ? "has-data" : "no-data"}
      data-sample-size={result.sampleSize}
      data-confidence={result.confidence ?? "none"}
      data-projection-status={projection?.status ?? "none"}
      className="gap-0"
    >
      <CardContent className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-6 sm:py-5">
        <div className="sm:w-40 sm:shrink-0">
          <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
            Module
          </p>
          <p className="mt-0.5 text-base font-semibold text-text">{moduleName}</p>
          {hasData ? (
            <p className="mt-1 text-xs text-text-muted">
              <span className="tabular-nums">{result.sampleSize}</span> question
              {result.sampleSize === 1 ? "" : "s"} ·{" "}
              <span className="capitalize">{result.confidence}</span> confidence
            </p>
          ) : (
            <p className="mt-1 text-xs text-text-muted">No data yet</p>
          )}
        </div>

        <div className="flex-1">
          <ReadinessRangeBar
            module={result.module}
            low={hasData ? result.range!.low : null}
            high={hasData ? result.range!.high : null}
            confidence={result.confidence}
            sampleSize={result.sampleSize}
            target={target}
          />
          {projectionDisplay ? (
            <p
              data-testid={`readiness-projection-${result.module}`}
              className={
                "mt-2 text-xs tabular-nums " +
                (projectionDisplay.tone === "warning"
                  ? "text-warning"
                  : projectionDisplay.tone === "positive"
                    ? "text-success"
                    : "text-text-muted")
              }
            >
              {projectionDisplay.text}
            </p>
          ) : null}
        </div>
      </CardContent>

      {/* Screen-reader / spec §9 explicit-evidence copy. Visible-when-no-css fallback. */}
      <p className="sr-only">
        {hasData
          ? `${formatModuleRangeCopy(
              result.module,
              result.sampleSize,
              result.range!,
              result.confidence!,
            )} Target: ${target.toFixed(1)}+`
          : `${moduleName}: No data yet — take the diagnostic or a pacing trainer session to get an estimate.`}
      </p>
    </Card>
  );
}

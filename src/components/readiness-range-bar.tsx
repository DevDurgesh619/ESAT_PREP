import * as React from "react";
import { cn } from "@/lib/utils";
import type { Module } from "@/db/enums";
import { MODULE_LABELS } from "@/components/modules";

export type ReadinessRangeBarProps = {
  module: Module;
  low: number | null;
  high: number | null;
  confidence: "low" | "medium" | "high" | null;
  sampleSize: number;
  target?: number;
  className?: string;
};

const SCALE_MIN = 1.0;
const SCALE_MAX = 9.0;

function pct(value: number): number {
  const clamped = Math.max(SCALE_MIN, Math.min(SCALE_MAX, value));
  return ((clamped - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * 100;
}

// Confidence intensity, rendered on the brand cyan ladder: brighter = more
// confident. Stays a single hue (never a separate color) per spec §9 framing.
function confidenceFill(confidence: "low" | "medium" | "high"): string {
  switch (confidence) {
    case "high":
      return "var(--brand-400)";
    case "medium":
      return "var(--brand-600)";
    case "low":
      return "var(--brand-800)";
  }
}

export function ReadinessRangeBar({
  module,
  low,
  high,
  confidence,
  sampleSize,
  target = 7.0,
  className,
}: ReadinessRangeBarProps) {
  const reactId = React.useId();
  const patternId = `hatch-${reactId.replace(/[^a-z0-9]/gi, "")}`;
  const hasData = low !== null && high !== null && confidence !== null;
  const moduleName = MODULE_LABELS[module] ?? module;

  if (!hasData) {
    return (
      <div
        className={cn(
          "relative h-14 w-full rounded-md bg-surface-muted",
          className,
        )}
        role="img"
        aria-label={`${moduleName} readiness range — not enough data yet`}
      >
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xs text-text-subtle">Not enough data yet</span>
        </div>
      </div>
    );
  }

  const lowPct = pct(low);
  const highPct = pct(high);
  const midPct = pct((low + high) / 2);
  const targetPct = pct(target);
  const fill = confidenceFill(confidence);
  const useHatch = confidence === "low";

  return (
    <div className={cn("w-full", className)}>
      <svg
        viewBox="0 0 100 28"
        preserveAspectRatio="none"
        className="h-7 w-full"
        role="img"
        aria-label={`${moduleName} readiness range ${low.toFixed(1)} to ${high.toFixed(1)}, ${confidence} confidence, based on ${sampleSize} questions. Target ${target.toFixed(1)}.`}
      >
        <defs>
          <pattern
            id={patternId}
            patternUnits="userSpaceOnUse"
            width="4"
            height="4"
            patternTransform="rotate(45)"
          >
            <rect width="4" height="4" fill={fill} />
            <line x1="0" y1="0" x2="0" y2="4" stroke="white" strokeWidth="1.2" strokeOpacity="0.55" />
          </pattern>
        </defs>

        {/* Track */}
        <rect data-slot="track" x="0" y="11" width="100" height="6" rx="3" fill="var(--surface-muted)" stroke="var(--border-default)" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />

        {/* Range segment */}
        <rect
          data-slot="range"
          x={lowPct}
          y="9"
          width={Math.max(0.5, highPct - lowPct)}
          height="10"
          rx="2"
          fill={useHatch ? `url(#${patternId})` : fill}
        />

        {/* Midpoint marker */}
        <line
          x1={midPct}
          y1="6"
          x2={midPct}
          y2="22"
          stroke="var(--text)"
          strokeWidth="0.6"
          vectorEffect="non-scaling-stroke"
        />

        {/* Target line (dashed) */}
        <line
          x1={targetPct}
          y1="3"
          x2={targetPct}
          y2="25"
          stroke="var(--text-muted)"
          strokeWidth="1"
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <div className="mt-1 flex items-center justify-between text-xs text-text-muted">
        <span className="tabular-nums">
          <span className="font-semibold text-text">{low.toFixed(1)}</span>
          <span className="mx-1">–</span>
          <span className="font-semibold text-text">{high.toFixed(1)}</span>
        </span>
        <span>
          Target <span className="tabular-nums font-medium text-text">{target.toFixed(1)}</span>
        </span>
      </div>
    </div>
  );
}

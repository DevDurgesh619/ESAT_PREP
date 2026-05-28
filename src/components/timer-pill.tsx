"use client";
import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

type TimerPillProps = {
  deadlineIso: string;
  warnAtSeconds?: number;
  onExpire?: () => void;
  className?: string;
};

function format(secs: number): string {
  if (secs <= 0) return "0:00";
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function announceText(secs: number): string {
  if (secs <= 0) return "Time is up.";
  const m = Math.floor(secs / 60);
  if (m === 0) return `${secs} seconds remaining.`;
  return `${m} minute${m === 1 ? "" : "s"} remaining.`;
}

export function TimerPill({
  deadlineIso,
  warnAtSeconds = 600,
  onExpire,
  className,
}: TimerPillProps) {
  const deadlineMs = new Date(deadlineIso).getTime();
  const [remaining, setRemaining] = useState(() =>
    Math.max(0, Math.round((deadlineMs - Date.now()) / 1000)),
  );
  const [announce, setAnnounce] = useState<string>("");
  const expiredRef = useRef(false);
  const lastAnnouncedTierRef = useRef<"normal" | "warn" | "critical" | "expired" | null>(null);

  useEffect(() => {
    let id: ReturnType<typeof setInterval> | null = null;
    const tick = () => {
      const next = Math.max(0, Math.round((deadlineMs - Date.now()) / 1000));
      setRemaining(next);

      // Tier-based announcement (avoid spamming aria-live every second).
      let tier: "normal" | "warn" | "critical" | "expired";
      if (next <= 0) tier = "expired";
      else if (next <= 60) tier = "critical";
      else if (next <= warnAtSeconds) tier = "warn";
      else tier = "normal";

      if (tier !== lastAnnouncedTierRef.current) {
        if (tier !== "normal") {
          setAnnounce(announceText(next));
        }
        lastAnnouncedTierRef.current = tier;
      }

      if (next <= 0 && !expiredRef.current) {
        expiredRef.current = true;
        if (id !== null) clearInterval(id);
        onExpire?.();
      }
    };

    tick();
    id = setInterval(tick, 1000);
    return () => {
      if (id !== null) clearInterval(id);
    };
  }, [deadlineMs, warnAtSeconds, onExpire]);

  const tone =
    remaining <= 0
      ? "expired"
      : remaining <= 60
        ? "critical"
        : remaining <= warnAtSeconds
          ? "warn"
          : "normal";

  return (
    <>
      <div
        role="timer"
        aria-live="off"
        data-testid="timer-pill"
        data-tone={tone}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold tabular-nums shadow-xs",
          "transition-colors",
          tone === "normal" && "border-border bg-surface text-text",
          tone === "warn" && "border-warning-border bg-warning-soft text-warning",
          tone === "critical" && "border-error-border bg-error-soft text-error",
          tone === "expired" && "border-error bg-error-soft text-error",
          className,
        )}
        style={{
          paddingTop: "max(0.375rem, env(safe-area-inset-top))",
        }}
      >
        <Clock className="size-4" aria-hidden="true" />
        <span>{format(remaining)}</span>
      </div>
      <span className="sr-only" aria-live="polite">
        {announce}
      </span>
    </>
  );
}

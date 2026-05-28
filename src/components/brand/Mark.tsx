// Stage UI.2 — brand mark. A geometric "readiness rising toward target"
// glyph: three ascending bars climbing toward a ring (the 7.0 target).
// Single-color via currentColor so it inherits the brand cyan anywhere.
import { cn } from "@/lib/utils";

export function Mark({
  className,
  title = "ESAT Prep",
}: {
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      role="img"
      aria-label={title}
      className={cn("size-7 text-brand-500", className)}
      fill="none"
    >
      {/* Ascending bars */}
      <rect x="3" y="20" width="5" height="9" rx="1.5" fill="currentColor" opacity="0.55" />
      <rect x="11" y="14" width="5" height="15" rx="1.5" fill="currentColor" opacity="0.78" />
      <rect x="19" y="8" width="5" height="21" rx="1.5" fill="currentColor" />
      {/* Target ring at the apex */}
      <circle cx="26.5" cy="6" r="3.4" stroke="currentColor" strokeWidth="2" />
      <circle cx="26.5" cy="6" r="0.9" fill="currentColor" />
    </svg>
  );
}

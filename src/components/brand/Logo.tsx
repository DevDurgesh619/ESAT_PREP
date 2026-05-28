// Stage UI.2 — full brand lockup: mark + "ESAT Prep" wordmark.
// Used in the app header and landing. The mark alone (<Mark />) is used
// where space is tight (mobile, favicon).
import { Mark } from "./Mark";
import { cn } from "@/lib/utils";

export function Logo({
  className,
  markClassName,
  wordmark = true,
}: {
  className?: string;
  markClassName?: string;
  wordmark?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Mark className={markClassName} />
      {wordmark ? (
        <span className="text-base font-semibold tracking-tight text-text">
          ESAT<span className="text-brand-400"> Prep</span>
        </span>
      ) : null}
    </span>
  );
}

import { cn } from "@/lib/utils";
import type { OutcomeClassification } from "@/db/enums";
import {
  CLASSIFICATION_DISPLAY,
  CLASSIFICATION_TONE_CLASSES,
} from "@/components/classification";

type ClassificationBadgeProps = {
  classification: OutcomeClassification;
  size?: "sm" | "md";
  showIcon?: boolean;
  className?: string;
};

export function ClassificationBadge({
  classification,
  size = "sm",
  showIcon = true,
  className,
}: ClassificationBadgeProps) {
  const display = CLASSIFICATION_DISPLAY[classification];
  const Icon = display.icon;
  return (
    <span
      data-classification={classification}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-medium whitespace-nowrap",
        CLASSIFICATION_TONE_CLASSES[display.tone],
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm",
        className,
      )}
    >
      {showIcon ? (
        <Icon className={cn(size === "sm" ? "size-3" : "size-3.5")} aria-hidden="true" />
      ) : null}
      <span>{display.label}</span>
    </span>
  );
}

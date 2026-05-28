import { CircleCheck, CircleX, Clock, Flag, Minus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { OutcomeClassification } from "@/db/enums";

export type ClassificationTone =
  | "success"
  | "success-muted"
  | "error"
  | "warning"
  | "muted";

export type ClassificationDisplay = {
  label: string;
  tone: ClassificationTone;
  icon: LucideIcon;
};

export const CLASSIFICATION_DISPLAY: Record<OutcomeClassification, ClassificationDisplay> = {
  correct_fast: { label: "Correct, in time", tone: "success", icon: CircleCheck },
  correct_slow: { label: "Correct, over time", tone: "success-muted", icon: CircleCheck },
  wrong_fast: { label: "Wrong, in time", tone: "error", icon: CircleX },
  wrong_slow: { label: "Wrong, over time", tone: "error", icon: CircleX },
  wrong_strategic_abandon: { label: "Marked as guess", tone: "warning", icon: Flag },
  unanswered: { label: "Unanswered", tone: "muted", icon: Clock },
  na: { label: "—", tone: "muted", icon: Minus },
};

export const CLASSIFICATION_TONE_CLASSES: Record<ClassificationTone, string> = {
  success: "bg-success-soft text-success border-success-border",
  "success-muted": "bg-success-soft/60 text-success border-success-border/60",
  error: "bg-error-soft text-error border-error-border",
  warning: "bg-warning-soft text-warning border-warning-border",
  muted: "bg-surface-muted text-text-muted border-border",
};

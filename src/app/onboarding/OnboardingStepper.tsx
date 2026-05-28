import { Check } from "lucide-react";

type StepDef = { num: number; label: string; href: string };

const STEPS: StepDef[] = [
  { num: 1, label: "Target courses", href: "/onboarding/courses" },
  { num: 2, label: "Your context", href: "/onboarding/context" },
  { num: 3, label: "Review", href: "/onboarding/review" },
];

export function OnboardingStepper({ currentStep }: { currentStep: 1 | 2 | 3 }) {
  return (
    <nav aria-label="Onboarding progress" className="mt-2">
      <ol className="flex items-center gap-2 sm:gap-3">
        {STEPS.map((s, idx) => {
          const isDone = s.num < currentStep;
          const isCurrent = s.num === currentStep;
          return (
            <li
              key={s.num}
              className="flex flex-1 items-center gap-2 sm:gap-3"
            >
              <div className="flex shrink-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`flex size-7 items-center justify-center rounded-full border text-xs font-semibold tabular-nums sm:size-8 sm:text-sm ${
                    isCurrent
                      ? "border-brand-500 bg-brand-500 text-background"
                      : isDone
                        ? "border-brand-500/40 bg-brand-500/10 text-brand-300"
                        : "border-border bg-surface text-text-subtle"
                  }`}
                >
                  {isDone ? <Check className="size-3.5 sm:size-4" /> : s.num}
                </span>
                <span
                  className={`hidden text-sm font-medium sm:inline ${
                    isCurrent
                      ? "text-text"
                      : isDone
                        ? "text-text-muted"
                        : "text-text-subtle"
                  }`}
                >
                  {s.label}
                </span>
              </div>
              {idx < STEPS.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={`h-px flex-1 ${
                    isDone ? "bg-brand-500/40" : "bg-border"
                  }`}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 text-sm font-medium text-text sm:hidden">
        Step {currentStep} of {STEPS.length} — {STEPS[currentStep - 1]!.label}
      </p>
    </nav>
  );
}

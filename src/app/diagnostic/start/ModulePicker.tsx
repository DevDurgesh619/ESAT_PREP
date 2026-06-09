"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { beginDiagnostic } from "./actions";
import { Button } from "@/components/ui/button";
import { MODULE_LABELS } from "@/components/modules";
import type { Module } from "@/db/enums";
import { cn } from "@/lib/utils";

// M1 is the only required ESAT module — locked on, can't be unchecked.
// The student picks up to 2 more from this list to bring the total to 3.
const OPTIONAL: Module[] = ["m2", "bio", "chem", "phys"];
const MAX_OPTIONAL = 2;

export function ModulePicker({
  initialOptional,
  errorMessage,
}: {
  initialOptional: Module[];
  errorMessage: string | null;
}) {
  const [selected, setSelected] = useState<Set<Module>>(
    () => new Set(initialOptional.filter((m) => OPTIONAL.includes(m))),
  );

  function toggle(m: Module) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(m)) {
        next.delete(m);
      } else {
        if (next.size >= MAX_OPTIONAL) return prev;
        next.add(m);
      }
      return next;
    });
  }

  const canSubmit = true; // M1-only is allowed (1-module diagnostic).
  const remaining = MAX_OPTIONAL - selected.size;

  return (
    <form action={beginDiagnostic} className="space-y-4">
      {errorMessage ? (
        <div
          role="alert"
          className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-sm text-error"
          data-testid="diagnostic-picker-error"
        >
          {errorMessage}
        </div>
      ) : null}

      {/* M1 is always sent — hidden input + visual locked chip. */}
      <input type="hidden" name="modules" value="m1" />

      <fieldset>
        <legend className="text-sm font-medium text-text">
          Pick the modules you want to be assessed on
        </legend>
        <p className="mt-1 text-xs text-text-muted">
          Maths 1 is the only required ESAT module. Add up to {MAX_OPTIONAL}{" "}
          more — pick the ones you’re most likely to face on the day.
        </p>

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <LockedChip label={MODULE_LABELS.m1} sublabel="Required" />
          {OPTIONAL.map((m) => {
            const isChecked = selected.has(m);
            const isDisabled = !isChecked && selected.size >= MAX_OPTIONAL;
            return (
              <label
                key={m}
                data-testid={`module-pick-${m}`}
                data-checked={isChecked ? "true" : "false"}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-md border bg-surface px-3 py-2.5 text-sm transition-colors",
                  isChecked
                    ? "border-brand-500 bg-brand-500/10 ring-1 ring-brand-500"
                    : isDisabled
                      ? "cursor-not-allowed border-border opacity-50"
                      : "border-border hover:border-border-strong",
                )}
              >
                <input
                  type="checkbox"
                  name="modules"
                  value={m}
                  checked={isChecked}
                  disabled={isDisabled}
                  onChange={() => toggle(m)}
                  className="size-4 rounded border-border accent-brand-500"
                />
                <span className="text-text">{MODULE_LABELS[m]}</span>
              </label>
            );
          })}
        </div>
        <p
          className="mt-2 text-xs text-text-subtle"
          data-testid="module-pick-counter"
        >
          {selected.size === 0
            ? `Pick up to ${MAX_OPTIONAL} more — or continue with Maths 1 only.`
            : remaining > 0
              ? `${selected.size} of ${MAX_OPTIONAL} selected. You can pick ${remaining} more.`
              : `${MAX_OPTIONAL} of ${MAX_OPTIONAL} selected.`}
        </p>
      </fieldset>

      <div>
        <Button
          type="submit"
          size="lg"
          data-testid="diagnostic-begin"
          disabled={!canSubmit}
        >
          Begin diagnostic
          <ArrowRight />
        </Button>
      </div>
    </form>
  );
}

function LockedChip({
  label,
  sublabel,
}: {
  label: string;
  sublabel: string;
}) {
  return (
    <div
      data-testid="module-pick-m1-locked"
      className="flex items-center gap-3 rounded-md border border-brand-500 bg-brand-500/10 px-3 py-2.5 text-sm ring-1 ring-brand-500"
    >
      <input
        type="checkbox"
        checked
        disabled
        aria-label={`${label} — required`}
        className="size-4 rounded border-border accent-brand-500"
      />
      <span className="flex-1 text-text">{label}</span>
      <span className="text-xs font-medium uppercase tracking-wide text-brand-300">
        {sublabel}
      </span>
    </div>
  );
}

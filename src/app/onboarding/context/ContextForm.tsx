"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { submitContextStep, type ContextActionState } from "./actions";
import {
  CURRENT_YEARS, GEOGRAPHIES, JEE_PRIORITIES, PARALLEL_CURRICULA, SITTINGS,
} from "@/db/enums";
import type { ContextStepInput } from "@/lib/onboarding/schemas";
import { Button } from "@/components/ui/button";
import { OnboardingStepper } from "../OnboardingStepper";

const initialState: ContextActionState = { error: null };

const FIELD_CLASS =
  "block w-full rounded-md border border-border bg-surface px-3 py-2.5 text-sm text-text shadow-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30";

function humanize(s: string): string {
  return s.replace(/_/g, " ");
}

export function ContextForm({
  schools,
  initial,
}: {
  schools: { id: string; name: string; city: string; country: string }[];
  initial: ContextStepInput | null;
}) {
  const [state, action, pending] = useActionState(submitContextStep, initialState);
  const [parallel, setParallel] = useState<string[]>(initial?.parallel_curricula ?? []);
  const hasJee = parallel.includes("jee_main") || parallel.includes("jee_advanced");

  return (
    <div>
      <OnboardingStepper currentStep={2} />

      <header className="relative mt-6 overflow-hidden rounded-xl border border-border bg-surface px-5 py-5 shadow-sm sm:px-6 sm:py-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-brand-500"
        />
        <p className="text-xs font-medium uppercase tracking-wide text-brand-300">
          Step 2 of 3
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          A bit about you
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-text-muted">
          A few quick details so we can tailor the curriculum and pacing to fit
          your schedule.
        </p>
      </header>

      <form action={action} className="mt-6 space-y-6">
        <Section title="Exam timing">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              name="target_sitting"
              label="Target ESAT sitting"
              required
              defaultValue={initial?.target_sitting}
            >
              {SITTINGS.map((s) => (
                <option key={s} value={s}>
                  {humanize(s)}
                </option>
              ))}
            </Select>
            <Select
              name="current_year"
              label="Current year"
              required
              defaultValue={initial?.current_year}
            >
              {CURRENT_YEARS.map((y) => (
                <option key={y} value={y}>
                  {humanize(y)}
                </option>
              ))}
            </Select>
          </div>
        </Section>

        <Section
          title="Parallel curricula"
          description="Anything you're studying alongside ESAT — pick all that apply."
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {PARALLEL_CURRICULA.map((c) => {
              const checked = parallel.includes(c);
              return (
                <label
                  key={c}
                  className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm transition-colors ${
                    checked
                      ? "border-brand-500/60 bg-brand-500/10 text-text"
                      : "border-border bg-surface text-text hover:border-brand-500/40"
                  }`}
                >
                  <input
                    type="checkbox"
                    name="parallel_curricula"
                    value={c}
                    checked={checked}
                    onChange={(e) => {
                      setParallel((prev) =>
                        e.target.checked
                          ? [...prev, c]
                          : prev.filter((p) => p !== c),
                      );
                    }}
                    className="size-4 cursor-pointer accent-brand-500"
                  />
                  <span className="flex-1 capitalize">{humanize(c)}</span>
                  {checked ? (
                    <Check
                      className="size-4 text-brand-300"
                      aria-hidden="true"
                    />
                  ) : null}
                </label>
              );
            })}
          </div>

          {hasJee ? (
            <div className="mt-4">
              <Select
                name="jee_priority"
                label="How important is JEE for you?"
                required
                defaultValue={initial?.jee_priority}
              >
                {JEE_PRIORITIES.filter((p) => p !== "na").map((p) => (
                  <option key={p} value={p}>
                    {humanize(p)}
                  </option>
                ))}
              </Select>
            </div>
          ) : (
            <input type="hidden" name="jee_priority" value="na" />
          )}
        </Section>

        <Section
          title="Your schedule"
          description="Roughly how much time you can give to ESAT each week."
        >
          <label className="block">
            <span className="block text-sm font-medium text-text">
              Weekly hours available
              <span className="ml-1 text-xs text-text-subtle">(1–40)</span>
            </span>
            <input
              name="weekly_hours_available"
              type="number"
              min={1}
              max={40}
              defaultValue={initial?.weekly_hours_available ?? 8}
              required
              className={`${FIELD_CLASS} mt-1.5 tabular-nums`}
            />
          </label>
        </Section>

        <Section title="Where you are">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              name="geography"
              label="Where you live"
              required
              defaultValue={initial?.geography}
            >
              {GEOGRAPHIES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
            <label className="block">
              <span className="block text-sm font-medium text-text">
                School{" "}
                <span className="text-xs font-normal text-text-subtle">
                  (optional)
                </span>
              </span>
              <select
                name="school_id"
                defaultValue={initial?.school_id ?? ""}
                className={`${FIELD_CLASS} mt-1.5`}
              >
                <option value="">— Not listed —</option>
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.city}, {s.country}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Section>

        {state.error ? (
          <p
            data-testid="form-error"
            className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-sm text-error"
          >
            {state.error}
          </p>
        ) : null}

        <div className="sticky bottom-0 -mx-4 flex flex-col-reverse gap-2 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:border-0 sm:bg-transparent sm:p-0">
          <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
            <Link href="/onboarding/courses">Back</Link>
          </Button>
          <Button
            type="submit"
            disabled={pending}
            size="lg"
            className="w-full sm:w-auto"
          >
            {pending ? "Saving…" : "Continue"}
            {!pending ? <ArrowRight /> : null}
          </Button>
        </div>
      </form>
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface px-4 py-4 sm:px-5 sm:py-5">
      <h2 className="text-sm font-semibold text-text">{title}</h2>
      {description ? (
        <p className="mt-1 text-xs text-text-subtle">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Select({
  name, label, required, defaultValue, children,
}: {
  name: string;
  label: string;
  required?: boolean;
  defaultValue?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-sm font-medium text-text">{label}</span>
      <select
        name={name}
        required={required}
        defaultValue={defaultValue ?? ""}
        className={`${FIELD_CLASS} mt-1.5`}
      >
        <option value="" disabled>—</option>
        {children}
      </select>
    </label>
  );
}

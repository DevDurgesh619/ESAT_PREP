"use client";
import { useActionState, useState } from "react";
import { submitContextStep, type ContextActionState } from "./actions";
import {
  CURRENT_YEARS, GEOGRAPHIES, JEE_PRIORITIES, PARALLEL_CURRICULA, SITTINGS,
} from "@/db/enums";
import type { ContextStepInput } from "@/lib/onboarding/schemas";

const initialState: ContextActionState = { error: null };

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
      <h2 className="text-xl font-semibold">Step 2 of 3 — Your context</h2>
      <p className="mt-1 text-sm text-gray-600">
        Helps us tailor the curriculum and pacing.
      </p>

      <form action={action} className="mt-6 space-y-5">
        <Select name="target_sitting" label="Target ESAT sitting" required defaultValue={initial?.target_sitting}>
          {SITTINGS.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
        </Select>

        <Select name="current_year" label="Current year" required defaultValue={initial?.current_year}>
          {CURRENT_YEARS.map((y) => <option key={y} value={y}>{y.replace("_", " ")}</option>)}
        </Select>

        <fieldset>
          <legend className="text-sm font-medium">Parallel curricula (any that apply)</legend>
          <div className="mt-2 grid grid-cols-2 gap-1">
            {PARALLEL_CURRICULA.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="parallel_curricula"
                  value={c}
                  checked={parallel.includes(c)}
                  onChange={(e) => {
                    setParallel((prev) =>
                      e.target.checked ? [...prev, c] : prev.filter((p) => p !== c),
                    );
                  }}
                />
                {c.replace("_", " ")}
              </label>
            ))}
          </div>
        </fieldset>

        {hasJee && (
          <Select name="jee_priority" label="JEE priority" required defaultValue={initial?.jee_priority}>
            {JEE_PRIORITIES.filter((p) => p !== "na").map((p) => (
              <option key={p} value={p}>{p.replace("_", " ")}</option>
            ))}
          </Select>
        )}
        {!hasJee && <input type="hidden" name="jee_priority" value="na" />}

        <label className="block">
          <span className="block text-sm font-medium">Weekly hours available (1–40)</span>
          <input
            name="weekly_hours_available"
            type="number"
            min={1} max={40}
            defaultValue={initial?.weekly_hours_available ?? 8}
            required
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
          />
        </label>

        <Select name="geography" label="Where you live" required defaultValue={initial?.geography}>
          {GEOGRAPHIES.map((g) => <option key={g} value={g}>{g}</option>)}
        </Select>

        <label className="block">
          <span className="block text-sm font-medium">School (optional)</span>
          <select
            name="school_id"
            defaultValue={initial?.school_id ?? ""}
            className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
          >
            <option value="">— Not listed —</option>
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {s.city}, {s.country}
              </option>
            ))}
          </select>
        </label>

        {state.error && (
          <p data-testid="form-error" className="text-sm text-red-600">{state.error}</p>
        )}
        <div className="flex gap-2">
          <a href="/onboarding/courses" className="rounded border border-gray-300 px-4 py-2 text-sm">
            Back
          </a>
          <button
            type="submit"
            disabled={pending}
            className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
          >
            {pending ? "Saving…" : "Continue"}
          </button>
        </div>
      </form>
    </div>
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
      <span className="block text-sm font-medium">{label}</span>
      <select
        name={name}
        required={required}
        defaultValue={defaultValue ?? ""}
        className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
      >
        <option value="" disabled>—</option>
        {children}
      </select>
    </label>
  );
}

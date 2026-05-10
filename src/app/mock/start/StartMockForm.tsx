"use client";
import { useActionState, useState } from "react";
import { startMockSession, type StartMockState } from "./actions";
import { MOCK_TOTAL_QUESTIONS } from "@/lib/mock/constants";
import type { Module } from "@/db/enums";

const initial: StartMockState = { error: null };

const MODULE_LABEL: Record<Module, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

export function StartMockForm({
  targetModules,
  poolByModule,
}: {
  targetModules: Module[];
  poolByModule: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(startMockSession, initial);
  const [module, setModule] = useState<Module | "">(targetModules[0] ?? "");
  const pool = module ? poolByModule[module] ?? 0 : 0;
  const sparse = module !== "" && pool < MOCK_TOTAL_QUESTIONS;

  return (
    <form action={action} className="mt-6 space-y-4">
      <label className="block">
        <span className="block text-sm font-medium">Module</span>
        <select
          name="module"
          required
          value={module}
          onChange={(e) => setModule(e.target.value as Module)}
          className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
          data-testid="mock-module"
        >
          <option value="" disabled>—</option>
          {targetModules.map((m) => (
            <option key={m} value={m}>
              {MODULE_LABEL[m]} ({poolByModule[m] ?? 0} fresh)
            </option>
          ))}
        </select>
      </label>

      {sparse && (
        <p data-testid="mock-pool-warning" className="text-sm text-amber-700">
          Only {pool} fresh question{pool === 1 ? "" : "s"} available in {module}
          {" "}— this mock will run shorter than the full {MOCK_TOTAL_QUESTIONS}.
          Content for this module is still being seeded.
        </p>
      )}

      {state.error && (
        <p data-testid="form-error" className="text-sm text-red-600">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending || pool === 0}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        data-testid="mock-start"
      >
        {pending ? "Starting…" : "Begin mock"}
      </button>
    </form>
  );
}

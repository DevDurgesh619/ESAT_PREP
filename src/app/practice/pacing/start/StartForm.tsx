"use client";
import { useActionState, useState } from "react";
import { startPacingSession, type StartActionState } from "./actions";
import type { Module } from "@/db/enums";

const initial: StartActionState = { error: null };

const MODULE_LABEL: Record<Module, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

export function StartForm({
  targetModules,
  poolByModule,
}: {
  targetModules: Module[];
  poolByModule: Record<string, number>;
}) {
  const [state, action, pending] = useActionState(startPacingSession, initial);
  const [module, setModule] = useState<Module | "">(targetModules[0] ?? "");
  const [count, setCount] = useState<number>(10);

  const pool = module ? poolByModule[module] ?? 0 : 0;
  const exhausted = module !== "" && pool < count;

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
          data-testid="trainer-module"
        >
          <option value="" disabled>—</option>
          {targetModules.map((m) => (
            <option key={m} value={m}>
              {MODULE_LABEL[m]} ({poolByModule[m] ?? 0} fresh)
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="block text-sm font-medium">Number of questions (1–25)</span>
        <input
          name="count"
          type="number"
          min={1}
          max={25}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          required
          className="mt-1 block w-full rounded border border-gray-300 px-3 py-2"
          data-testid="trainer-count"
        />
      </label>

      {exhausted && (
        <p data-testid="pool-warning" className="text-sm text-amber-700">
          Only {pool} fresh question{pool === 1 ? "" : "s"} available in {module}.
          The session will run with {pool} {pool === 1 ? "question" : "questions"}.
        </p>
      )}

      {state.error && (
        <p data-testid="form-error" className="text-sm text-red-600">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending || pool === 0}
        className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        data-testid="trainer-start"
      >
        {pending ? "Starting…" : "Start"}
      </button>
    </form>
  );
}

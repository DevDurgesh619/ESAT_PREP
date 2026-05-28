"use client";
import { useActionState, useState } from "react";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { startMockSession, type StartMockState } from "./actions";
import { MOCK_TOTAL_QUESTIONS } from "@/lib/mock/constants";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MODULE_LABELS } from "@/components/modules";
import type { Module } from "@/db/enums";

const initial: StartMockState = { error: null };

const NATIVE_SELECT_CLASSES =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

export function StartMockForm({
  targetModules,
  poolByModule,
  initialModule,
}: {
  targetModules: Module[];
  poolByModule: Record<string, number>;
  initialModule?: string | null;
}) {
  const [state, action, pending] = useActionState(startMockSession, initial);
  const [module, setModule] = useState<Module | "">(
    (initialModule as Module | undefined) ?? targetModules[0] ?? "",
  );
  const pool = module ? (poolByModule[module] ?? 0) : 0;
  const sparse = module !== "" && pool < MOCK_TOTAL_QUESTIONS;

  return (
    <form action={action} className="mt-6 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="mock-module-select">Module</Label>
        <select
          id="mock-module-select"
          name="module"
          required
          value={module}
          onChange={(e) => setModule(e.target.value as Module)}
          className={NATIVE_SELECT_CLASSES}
          data-testid="mock-module"
        >
          <option value="" disabled>
            —
          </option>
          {targetModules.map((m) => (
            <option key={m} value={m}>
              {MODULE_LABELS[m]} ({poolByModule[m] ?? 0} fresh)
            </option>
          ))}
        </select>
      </div>

      {sparse ? (
        <p
          data-testid="mock-pool-warning"
          className="flex items-start gap-2 rounded-md border border-warning-border bg-warning-soft p-3 text-sm text-warning"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Only <span className="tabular-nums font-semibold">{pool}</span> fresh
            question{pool === 1 ? "" : "s"} available in {module} — this mock will
            run shorter than the full{" "}
            <span className="tabular-nums">{MOCK_TOTAL_QUESTIONS}</span>. Content
            for this module is still being seeded.
          </span>
        </p>
      ) : null}

      {state.error ? (
        <p data-testid="form-error" className="text-sm text-error">
          {state.error}
        </p>
      ) : null}

      <Button
        type="submit"
        disabled={pending || pool === 0}
        data-testid="mock-start"
        className="w-full sm:w-auto"
      >
        {pending ? "Starting…" : "Begin mock"}
        {!pending ? <ArrowRight /> : null}
      </Button>
    </form>
  );
}

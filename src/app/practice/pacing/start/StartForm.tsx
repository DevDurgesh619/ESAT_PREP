"use client";
import { useActionState, useState } from "react";
import { ArrowRight, TriangleAlert } from "lucide-react";
import { startPacingSession, type StartActionState } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { MODULE_LABELS } from "@/components/modules";
import type { Module } from "@/db/enums";

const initial: StartActionState = { error: null };

const NATIVE_SELECT_CLASSES =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

export function StartForm({
  targetModules,
  poolByModule,
  initialModule,
  initialCount,
}: {
  targetModules: Module[];
  poolByModule: Record<string, number>;
  initialModule?: string | null;
  initialCount?: number | null;
}) {
  const [state, action, pending] = useActionState(startPacingSession, initial);
  const [module, setModule] = useState<Module | "">(
    (initialModule as Module | undefined) ?? targetModules[0] ?? "",
  );
  const [count, setCount] = useState<number>(initialCount ?? 10);

  const pool = module ? (poolByModule[module] ?? 0) : 0;
  const ABSOLUTE_MAX = 25;
  const exhausted = module !== "" && pool < count;

  return (
    <form action={action} className="mt-6 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="trainer-module-select">Module</Label>
        <select
          id="trainer-module-select"
          name="module"
          required
          value={module}
          onChange={(e) => setModule(e.target.value as Module)}
          className={NATIVE_SELECT_CLASSES}
          data-testid="trainer-module"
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

      <div className="space-y-1.5">
        <Label htmlFor="trainer-count-input">
          Number of questions{" "}
          <span className="font-normal text-text-subtle">(1–{ABSOLUTE_MAX})</span>
        </Label>
        <Input
          id="trainer-count-input"
          name="count"
          type="number"
          inputMode="numeric"
          min={1}
          max={ABSOLUTE_MAX}
          value={count}
          onChange={(e) => setCount(Number(e.target.value))}
          required
          data-testid="trainer-count"
          className="tabular-nums"
        />
        {module ? (
          <p className="text-xs text-text-subtle">
            <span className="tabular-nums font-medium">{pool}</span> fresh
            question{pool === 1 ? "" : "s"} in stock for {MODULE_LABELS[module as Module]}.
          </p>
        ) : null}
      </div>

      {exhausted ? (
        <p
          data-testid="pool-warning"
          className={cn(
            "flex items-start gap-2 rounded-md border border-warning-border bg-warning-soft p-3 text-sm text-warning",
          )}
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            Only <span className="tabular-nums font-semibold">{pool}</span> fresh
            question{pool === 1 ? "" : "s"} available in {module}. The session will
            run with <span className="tabular-nums font-semibold">{pool}</span>{" "}
            {pool === 1 ? "question" : "questions"}.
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
        data-testid="trainer-start"
        className="w-full sm:w-auto"
      >
        {pending ? "Starting…" : "Start session"}
        {!pending ? <ArrowRight /> : null}
      </Button>
    </form>
  );
}

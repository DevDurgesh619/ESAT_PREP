import { Check } from "lucide-react";
import {
  DIAGNOSTIC_TARGET_TOTAL,
  DIAGNOSTIC_TIME_SECONDS,
} from "@/lib/diagnostic/select-diagnostic-questions";
import { Card } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/session";
import { MODULES, type Module } from "@/db/enums";
import { ModulePicker } from "./ModulePicker";

export default async function DiagnosticStartPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const sp = await searchParams;
  const minutes = Math.round(DIAGNOSTIC_TIME_SECONDS / 60);

  // Pre-fill the picker from the user's target modules when they're signed
  // in and have completed onboarding. They can still uncheck / change.
  const cu = await getCurrentUser();
  const targetModules = ((cu?.profile?.targetModules ?? []) as string[]).filter(
    (m): m is Module => (MODULES as readonly string[]).includes(m),
  );
  const initialOptional = targetModules.filter((m) => m !== "m1");
  const errorMessage = sp.error ? humanizeError(sp.error) : null;

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Diagnostic
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Where are you on the ESAT?
        </h1>
        <p className="mt-2 max-w-prose text-sm text-text-muted">
          A <span className="tabular-nums">{DIAGNOSTIC_TARGET_TOTAL}</span>-question,{" "}
          <span className="tabular-nums">{minutes}</span>-minute diagnostic. We’ll
          estimate a readiness range for each module you pick, using the same
          timing engine students see in our pacing trainer and full mocks. No
          signup required to take it. Email at the end so we can send your
          results.
        </p>
      </header>

      <Card className="mt-6 gap-0">
        <ul className="space-y-2.5 px-4 py-5 text-sm sm:px-6 sm:py-6">
          {[
            "Maths 1 is the only required ESAT module. You’ll be assessed on Maths 1 plus the others you pick below.",
            "You can skip questions — we don’t penalize blanks.",
            "Your range comes with an explicit confidence label (low / medium / high) so you know how seriously to read it.",
          ].map((line) => (
            <li key={line} className="flex items-start gap-2">
              <Check
                className="mt-0.5 size-4 shrink-0 text-brand-400"
                aria-hidden="true"
              />
              <span className="text-text">{line}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-6 gap-0">
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          <ModulePicker
            initialOptional={initialOptional}
            errorMessage={errorMessage}
          />
        </div>
      </Card>
    </main>
  );
}

function humanizeError(code: string): string {
  if (code === "pick at most 2 modules besides Maths 1") {
    return "Pick at most 2 modules besides Maths 1.";
  }
  if (code.startsWith("invalid module")) {
    return "One of the selected modules wasn't recognized. Please try again.";
  }
  return code;
}

import { ArrowRight, Check } from "lucide-react";
import { beginDiagnostic } from "./actions";
import {
  DIAGNOSTIC_TARGET_TOTAL,
  DIAGNOSTIC_TIME_SECONDS,
} from "@/lib/diagnostic/select-diagnostic-questions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default function DiagnosticStartPage() {
  const minutes = Math.round(DIAGNOSTIC_TIME_SECONDS / 60);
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
          estimate a readiness range for each module with the same timing engine
          students use in our pacing trainer and full mocks. No signup required to
          take it. Email at the end so we can send your results.
        </p>
      </header>

      <Card className="mt-6 gap-0">
        <ul className="space-y-2.5 px-4 py-5 text-sm sm:px-6 sm:py-6">
          {[
            "Maths 1 is the only required ESAT module. You’ll be assessed on Maths 1 plus the two others you’re most likely to face.",
            "You’ll see a mix of Maths 1, Maths 2, and one science module.",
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

      <form action={beginDiagnostic} className="mt-6">
        <Button type="submit" size="lg" data-testid="diagnostic-begin">
          Begin diagnostic
          <ArrowRight />
        </Button>
      </form>
    </main>
  );
}

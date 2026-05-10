import { beginDiagnostic } from "./actions";
import {
  DIAGNOSTIC_TARGET_TOTAL,
  DIAGNOSTIC_TIME_SECONDS,
} from "@/lib/diagnostic/select-diagnostic-questions";

export default function DiagnosticStartPage() {
  const minutes = Math.round(DIAGNOSTIC_TIME_SECONDS / 60);
  return (
    <div>
      <h2 className="text-xl font-semibold">Where are you on the ESAT?</h2>
      <p className="mt-2 text-sm text-gray-700">
        A {DIAGNOSTIC_TARGET_TOTAL}-question, {minutes}-minute diagnostic.
        We&rsquo;ll estimate your readiness range across modules with the same
        timing engine students use in our pacing trainer and full mocks. No
        signup required to take it. Email at the end so we can send your
        results.
      </p>

      <ul className="mt-4 space-y-1 text-sm text-gray-700">
        <li>· You&rsquo;ll see a mix of m1, m2, and one science module.</li>
        <li>· You can skip questions — we don&rsquo;t penalize blanks.</li>
        <li>
          · Your range comes with an explicit confidence label (low / medium /
          high) so you know how seriously to read it.
        </li>
      </ul>

      <form action={beginDiagnostic} className="mt-6">
        <button
          type="submit"
          className="rounded bg-black px-4 py-2 text-white"
          data-testid="diagnostic-begin"
        >
          Begin diagnostic
        </button>
      </form>
    </div>
  );
}

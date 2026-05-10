import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getTrainerResults, loadTrainerSession } from "@/lib/practice/trainer";

const CLASSIFICATION_LABEL: Record<string, string> = {
  correct_fast: "Correct, within target",
  correct_slow: "Correct, over target",
  wrong_fast: "Wrong, within target",
  wrong_slow: "Wrong, over target",
  wrong_strategic_abandon: "Wrong (marked guess) — strategic abandon",
  unanswered: "Unanswered",
};

const CLASS_ORDER = [
  "correct_fast",
  "correct_slow",
  "wrong_fast",
  "wrong_strategic_abandon",
  "wrong_slow",
  "unanswered",
];

type Props = { params: Promise<{ sessionId: string }> };

export default async function PacingResultsPage({ params }: Props) {
  const { sessionId } = await params;
  const cu = await requireUser();
  const sess = await loadTrainerSession(sessionId).catch(() => null);
  if (!sess) notFound();
  if (sess.userId !== cu.user.id) redirect("/practice/pacing/start");

  const r = await getTrainerResults(sessionId);

  return (
    <div>
      <h2 className="text-xl font-semibold">Session results</h2>
      <p className="mt-1 text-sm text-gray-600">
        Module {r.module} · {r.totalQuestions} question{r.totalQuestions === 1 ? "" : "s"}
      </p>

      <section
        className="mt-6 rounded border border-gray-300 bg-white p-4 text-sm"
        data-testid="results-summary"
      >
        <h3 className="font-medium">Outcome breakdown</h3>
        <ul className="mt-2 space-y-1">
          {CLASS_ORDER.map((cls) => {
            const n = r.classificationCounts[cls] ?? 0;
            return (
              <li key={cls} data-testid={`results-${cls}`}>
                <strong>{CLASSIFICATION_LABEL[cls] ?? cls}:</strong> {n}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="mt-4 rounded border border-gray-300 bg-white p-4 text-sm">
        <p>
          Median time:{" "}
          <span data-testid="results-median">
            {r.medianTimeSeconds == null ? "—" : `${r.medianTimeSeconds.toFixed(0)}s`}
          </span>
        </p>
        <p>
          Within-target ratio:{" "}
          <span data-testid="results-within-ratio">
            {r.withinTargetRatio == null ? "—" : `${Math.round(r.withinTargetRatio * 100)}%`}
          </span>
        </p>
      </section>

      <div className="mt-6 flex gap-3">
        <Link href="/practice/pacing/start" className="rounded bg-black px-4 py-2 text-sm text-white">
          New session
        </Link>
        <Link href="/dashboard" className="rounded border border-gray-300 px-4 py-2 text-sm">
          Dashboard
        </Link>
      </div>
    </div>
  );
}

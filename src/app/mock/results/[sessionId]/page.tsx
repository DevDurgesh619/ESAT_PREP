import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { loadMockSession } from "@/lib/mock/mock-session";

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

export default async function MockResultsPage({ params }: Props) {
  const { sessionId } = await params;
  const cu = await requireUser();
  const sess = await loadMockSession(sessionId).catch(() => null);
  if (!sess) notFound();
  if (sess.userId !== cu.user.id) redirect("/mock/start");

  // Aggregate classifications + per-question rows.
  const classRows = await db.execute(sql`
    SELECT outcome_classification, count(*)::int AS n
      FROM action
     WHERE context_session_id = ${sessionId}
     GROUP BY outcome_classification
  `);
  const counts: Record<string, number> = {};
  for (const r of classRows.rows) counts[String(r.outcome_classification)] = Number(r.n);

  const total = sess.state.total_questions;
  const correct = (counts["correct_fast"] ?? 0) + (counts["correct_slow"] ?? 0);
  const blanks = counts["unanswered"] ?? 0;

  return (
    <div>
      <h2 className="text-xl font-semibold">Mock results</h2>
      <p className="mt-1 text-sm text-gray-600">
        Module {sess.state.module} · {total} question{total === 1 ? "" : "s"}
        {sess.status === "expired" ? " · timed out" : ""}
      </p>

      <section
        className="mt-6 rounded border border-gray-300 bg-white p-4 text-sm"
        data-testid="results-summary"
      >
        <p>
          <strong>Raw score:</strong>{" "}
          <span data-testid="results-raw-score">{correct}</span> / {total}
        </p>
        <p>
          <strong>Blanks:</strong>{" "}
          <span data-testid="results-blanks">{blanks}</span>
        </p>
      </section>

      <section className="mt-4 rounded border border-gray-300 bg-white p-4 text-sm">
        <h3 className="font-medium">Outcome breakdown</h3>
        <ul className="mt-2 space-y-1">
          {CLASS_ORDER.map((cls) => {
            const n = counts[cls] ?? 0;
            return (
              <li key={cls} data-testid={`results-${cls}`}>
                <strong>{CLASSIFICATION_LABEL[cls] ?? cls}:</strong> {n}
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-6 flex gap-3">
        <Link href="/mock/start" className="rounded bg-black px-4 py-2 text-sm text-white">
          New mock
        </Link>
        <Link href="/dashboard" className="rounded border border-gray-300 px-4 py-2 text-sm">
          Dashboard
        </Link>
      </div>
    </div>
  );
}

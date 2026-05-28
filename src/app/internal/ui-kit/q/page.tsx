// Stage H — admin-only preview list of all imported real-content questions.
// Lists every content_item whose external_id begins with `engaa_` or `nsaa_`
// (the imported paper format). Click a row to render through the live
// QuestionCard component, exactly as it would appear in session review.
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { Card, CardContent } from "@/components/ui/card";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

type Row = {
  external_id: string;
  module: string;
  difficulty_band: string | null;
  has_diagram: boolean;
};

export default async function UiKitQuestionList() {
  const cu = await requireUser();
  if (cu.user.role !== "admin") notFound();

  const rows = (
    await db.execute(sql`
      SELECT ci.external_id,
             ci.module::text                                            AS module,
             ci.difficulty_band                                         AS difficulty_band,
             (civ.question_body LIKE '%/api/content-image/%')           AS has_diagram
        FROM content_item ci
        JOIN content_item_version civ ON civ.id = ci.current_version_id
       WHERE ci.external_id LIKE 'engaa_%' OR ci.external_id LIKE 'nsaa_%'
       ORDER BY ci.external_id ASC
    `)
  ).rows as unknown as Row[];

  // Group by paper-slug for navigation.
  const byPaper = new Map<string, Row[]>();
  for (const r of rows) {
    const slug = r.external_id.replace(/_q\d+$/, "");
    const arr = byPaper.get(slug) ?? [];
    arr.push(r);
    byPaper.set(slug, arr);
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-8">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Internal
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-text">
          Question preview
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-text-muted">
          Every imported real-content question, rendered through the live{" "}
          <code>QuestionCard</code>. The diamond marker means the question body
          carries a diagram.
        </p>
        <p className="mt-2 text-xs text-text-muted">
          {rows.length} questions across {byPaper.size} paper(s).
        </p>
      </header>

      <div className="space-y-6">
        {Array.from(byPaper.entries()).map(([paper, items]) => (
          <section key={paper}>
            <h2 className="mb-2 font-mono text-xs uppercase tracking-wide text-text-subtle">
              {paper.replace(/_/g, " ")}
            </h2>
            <Card className="gap-0">
              <CardContent className="grid grid-cols-1 gap-1 px-3 py-3 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((r) => (
                  <Link
                    key={r.external_id}
                    href={`/internal/ui-kit/q/${r.external_id}`}
                    className="flex items-center justify-between rounded-md px-3 py-1.5 text-sm hover:bg-surface-muted"
                  >
                    <span className="font-mono text-text">{r.external_id}</span>
                    <span className="ml-2 inline-flex items-center gap-1.5 text-xs text-text-muted">
                      <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-medium">
                        {r.module}
                      </span>
                      {r.difficulty_band && r.difficulty_band !== "unrated" ? (
                        <span className="rounded-full bg-surface-muted px-1.5 py-0.5 font-medium">
                          {r.difficulty_band}
                        </span>
                      ) : null}
                      {r.has_diagram ? (
                        <span className="text-brand-400" aria-label="has diagram">◆</span>
                      ) : null}
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          </section>
        ))}
      </div>
    </main>
  );
}

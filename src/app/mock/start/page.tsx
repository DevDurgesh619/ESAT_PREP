import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { pgTextArray } from "@/lib/db/pg-array";
import { MOCK_ANTI_REPEAT_DAYS, MOCK_TOTAL_QUESTIONS } from "@/lib/mock/select-mock-questions";
import { StartMockForm } from "./StartMockForm";

type Props = { searchParams: Promise<{ module?: string }> };

export default async function StartMockPage({ searchParams }: Props) {
  const cu = await requireUser();
  const targetModules = cu.profile?.targetModules ?? [];
  const userId = cu.user.id;
  const sp = await searchParams;
  const initialModule = targetModules.includes(sp.module as never)
    ? (sp.module as string)
    : null;

  // Per-module fresh-pool sizes (active items minus those answered in last 30 days).
  const rows = await db.execute(sql`
    SELECT ci.module::text AS module, count(*)::int AS pool_size
      FROM content_item ci
     WHERE ci.module::text = ANY(${pgTextArray(targetModules)})
       AND ci.status = 'active'
       AND ci.item_type = 'exam_item'
       AND ci.current_version_id IS NOT NULL
       AND ci.id NOT IN (
         SELECT a.content_item_id FROM action a
          WHERE a.user_id = ${userId}
            AND a.occurred_at > now() - (INTERVAL '1 day' * ${MOCK_ANTI_REPEAT_DAYS})
       )
     GROUP BY ci.module
  `);
  const poolByModule: Record<string, number> = {};
  for (const m of targetModules) poolByModule[m] = 0;
  for (const r of rows.rows) {
    poolByModule[String(r.module)] = Number(r.pool_size);
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 lg:px-8">
      <header>
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Mock
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Start a mock
        </h1>
        <p className="mt-1.5 text-sm text-text-muted">
          <span className="tabular-nums">{MOCK_TOTAL_QUESTIONS}</span> questions,
          40 minutes, no per-question timer. Flag, navigate, and eliminate options.
          Submitting with blanks prompts for confirmation.
        </p>
      </header>
      <div className="mt-6 rounded-lg border border-border bg-surface px-4 py-5 shadow-xs sm:px-6 sm:py-6">
        <StartMockForm
          targetModules={targetModules}
          poolByModule={poolByModule}
          initialModule={initialModule}
        />
      </div>
    </main>
  );
}

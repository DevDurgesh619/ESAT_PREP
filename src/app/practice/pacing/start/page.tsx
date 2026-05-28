import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { ANTI_REPEAT_DAYS } from "@/lib/practice/select-questions";
import { pgTextArray } from "@/lib/db/pg-array";
import { Card } from "@/components/ui/card";
import { StartForm } from "./StartForm";

type Props = {
  searchParams: Promise<{
    module?: string;
    count?: string;
    topic_group?: string;
  }>;
};

export default async function StartPacingPage({ searchParams }: Props) {
  const cu = await requireUser();
  const targetModules = cu.profile?.targetModules ?? [];
  const sp = await searchParams;
  const initialModule = targetModules.includes(sp.module as never)
    ? (sp.module as string)
    : null;
  const parsedCount = Number(sp.count);
  const initialCount =
    Number.isFinite(parsedCount) && parsedCount >= 1 && parsedCount <= 25
      ? parsedCount
      : null;

  const userId = cu.user.id;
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
            AND a.occurred_at > now() - (INTERVAL '1 day' * ${ANTI_REPEAT_DAYS})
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
          Practice
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          89-second pacing trainer
        </h1>
        <p className="mt-1.5 text-sm text-text-muted">
          Pick a module and number of questions. Each item gives you the target
          time of the underlying exam item. Aim to answer within target.
        </p>
      </header>

      <Card className="mt-6 gap-0">
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          <StartForm
            targetModules={targetModules}
            poolByModule={poolByModule}
            initialModule={initialModule}
            initialCount={initialCount}
          />
        </div>
      </Card>
    </main>
  );
}

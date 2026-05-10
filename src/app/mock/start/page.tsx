import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { pgTextArray } from "@/lib/db/pg-array";
import { MOCK_ANTI_REPEAT_DAYS, MOCK_TOTAL_QUESTIONS } from "@/lib/mock/select-mock-questions";
import { StartMockForm } from "./StartMockForm";

export default async function StartMockPage() {
  const cu = await requireUser();
  const targetModules = cu.profile?.targetModules ?? [];
  const userId = cu.user.id;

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
    <div>
      <h2 className="text-xl font-semibold">Start a mock</h2>
      <p className="mt-1 text-sm text-gray-600">
        {MOCK_TOTAL_QUESTIONS} questions, 40 minutes, no per-question timer.
        You can flag, navigate, and eliminate options. Submitting with blanks
        will prompt for confirmation.
      </p>
      <StartMockForm targetModules={targetModules} poolByModule={poolByModule} />
    </div>
  );
}

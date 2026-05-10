import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { ANTI_REPEAT_DAYS } from "@/lib/practice/select-questions";
import { pgTextArray } from "@/lib/db/pg-array";
import { StartForm } from "./StartForm";

export default async function StartPacingPage() {
  const cu = await requireUser();
  const targetModules = cu.profile?.targetModules ?? [];

  // Per-module pool sizes (active items minus those answered in the last 7 days).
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
    <div>
      <h2 className="text-xl font-semibold">89-second pacing trainer</h2>
      <p className="mt-1 text-sm text-gray-600">
        Pick a module and the number of questions. Each question gives you the
        target time of the underlying exam item. Aim to answer within target.
      </p>
      <StartForm targetModules={targetModules} poolByModule={poolByModule} />
    </div>
  );
}

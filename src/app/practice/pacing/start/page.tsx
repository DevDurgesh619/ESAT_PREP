import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { ANTI_REPEAT_DAYS } from "@/lib/practice/select-questions";
import { StartForm } from "./StartForm";

export default async function StartPacingPage() {
  const cu = await requireUser();
  const targetModules = cu.profile?.targetModules ?? [];

  // Per-module pool sizes (active items minus those answered in the last 7 days).
  const userId = cu.user.id;
  const poolByModule: Record<string, number> = {};
  for (const m of targetModules) {
    const rows = await db.execute(sql`
      SELECT count(*)::int AS pool_size
        FROM content_item ci
       WHERE ci.module = ${m}
         AND ci.status = 'active'
         AND ci.item_type = 'exam_item'
         AND ci.current_version_id IS NOT NULL
         AND ci.id NOT IN (
           SELECT a.content_item_id FROM action a
            WHERE a.user_id = ${userId}
              AND a.occurred_at > now() - (INTERVAL '1 day' * ${ANTI_REPEAT_DAYS})
         )
    `);
    poolByModule[m] = Number(rows.rows[0]?.pool_size ?? 0);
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

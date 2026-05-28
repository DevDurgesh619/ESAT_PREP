// Question selection for the pacing trainer. Anti-repetition: 7 days.
// Filters: status='active', module=target, item_type='exam_item',
// current_version_id IS NOT NULL.
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Module } from "@/db/enums";
import { EXCLUDE_TEST_FIXTURES_CI } from "@/lib/content/test-fixture-filter";

export const ANTI_REPEAT_DAYS = 7;

export type SelectedPracticeQuestion = {
  contentItemId: string;
  contentItemVersionId: string;
};

export type SelectionResult = {
  questions: SelectedPracticeQuestion[];
  poolSize: number;        // total eligible items (before LIMIT)
  servedCount: number;     // length of `questions`
  poolExhausted: boolean;  // poolSize < requested
};

/**
 * Pick `count` random eligible questions for the user. Eligibility:
 *   - module matches
 *   - status='active' (admin-cleared QA; rights-gate still soft per spec §16.3)
 *   - item_type='exam_item'
 *   - has a current_version_id (Stage C invariant)
 *   - user has NO Action for this content_item in the last ANTI_REPEAT_DAYS
 */
export async function selectPracticeQuestions(
  userId: string,
  module: Module,
  count: number,
): Promise<SelectionResult> {
  // poolSize first (without LIMIT); allows the start page to surface
  // pool-exhaustion warnings before a session is created.
  const poolSizeRows = await db.execute(sql`
    SELECT count(*) AS pool_size
      FROM content_item ci
     WHERE ci.module = ${module}
       AND ci.status = 'active'
       AND ci.item_type = 'exam_item'
       AND ci.current_version_id IS NOT NULL
       ${EXCLUDE_TEST_FIXTURES_CI}
       AND ci.id NOT IN (
         SELECT a.content_item_id
           FROM action a
          WHERE a.user_id = ${userId}
            AND a.occurred_at > now() - (INTERVAL '1 day' * ${ANTI_REPEAT_DAYS})
       )
  `);
  const poolSize = Number(poolSizeRows.rows[0]?.pool_size ?? 0);

  const rows = await db.execute(sql`
    SELECT ci.id AS content_item_id, ci.current_version_id AS content_item_version_id
      FROM content_item ci
     WHERE ci.module = ${module}
       AND ci.status = 'active'
       AND ci.item_type = 'exam_item'
       AND ci.current_version_id IS NOT NULL
       ${EXCLUDE_TEST_FIXTURES_CI}
       AND ci.id NOT IN (
         SELECT a.content_item_id
           FROM action a
          WHERE a.user_id = ${userId}
            AND a.occurred_at > now() - (INTERVAL '1 day' * ${ANTI_REPEAT_DAYS})
       )
     ORDER BY random()
     LIMIT ${count}
  `);

  const questions: SelectedPracticeQuestion[] = rows.rows.map((r) => ({
    contentItemId: String(r.content_item_id),
    contentItemVersionId: String(r.content_item_version_id),
  }));

  return {
    questions,
    poolSize,
    servedCount: questions.length,
    poolExhausted: poolSize < count,
  };
}

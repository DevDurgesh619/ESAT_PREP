// Stratified question selection for mocks per spec §7.4:
//  - module + status='active' + item_type='exam_item' + has current version
//  - 30-day anti-repetition (longer than the trainer's 7-day)
//  - 30/50/20 difficulty stratification (easy/medium/hard) of total
//  - ≤4 questions from any single level-1 topic group
//  - random within strata
//
// Sparse-content fallback: when a band is short, fill from 'unrated' first,
// then from adjacent bands. Mock creation never throws "not enough hard
// questions"; sparse-pool sessions emit a `mock_pool_substitution` SessionEvent
// (caller's responsibility — selector returns the substitution count).
import { sql } from "drizzle-orm";
import { db } from "@/db";
import type { Module } from "@/db/enums";
import { EXCLUDE_TEST_FIXTURES_CI } from "@/lib/content/test-fixture-filter";
import {
  MOCK_ANTI_REPEAT_DAYS,
  MOCK_TOTAL_QUESTIONS,
  MOCK_TOPIC_GROUP_CAP,
  TARGET_BY_BAND,
} from "./constants";

export {
  MOCK_ANTI_REPEAT_DAYS,
  MOCK_TOTAL_QUESTIONS,
  MOCK_TOPIC_GROUP_CAP,
  TARGET_BY_BAND,
};

export type EligibleItem = {
  contentItemId: string;
  contentItemVersionId: string;
  difficultyBand: "easy" | "medium" | "hard" | "unrated";
  primaryTopicId: string;
  level1GroupId: string; // primary topic's level-1 ancestor
};

export type SelectedMockQuestion = EligibleItem;

export type MockSelectionResult = {
  questions: SelectedMockQuestion[];
  substitutionCount: number; // how many came from 'unrated' fallback
  poolSize: number; // total eligible items (any band) before stratification
  poolExhausted: boolean; // poolSize < MOCK_TOTAL_QUESTIONS
};

/**
 * Fetch the eligible pool. Joins through topic.parent_id once to attach the
 * level-1 group id (level-1 = the parent of a primary topic, given the
 * 0-module / 1-group / 2-topic hierarchy from spec §3).
 */
async function fetchEligibleItems(
  userId: string,
  module: Module,
): Promise<EligibleItem[]> {
  const rows = await db.execute(sql`
    WITH topic_groups AS (
      SELECT t.id AS topic_id,
             COALESCE(p.id, t.id) AS group_id  -- if no parent, treat self as group
        FROM topic t
        LEFT JOIN topic p
               ON p.id = t.parent_id
              AND p.level = 1
    )
    SELECT ci.id              AS content_item_id,
           ci.current_version_id AS content_item_version_id,
           ci.difficulty_band  AS difficulty_band,
           ci.primary_topic_id AS primary_topic_id,
           tg.group_id         AS level1_group_id
      FROM content_item ci
      JOIN topic_groups tg ON tg.topic_id = ci.primary_topic_id
     WHERE ci.module = ${module}
       AND ci.status = 'active'
       AND ci.item_type = 'exam_item'
       AND ci.current_version_id IS NOT NULL
       ${EXCLUDE_TEST_FIXTURES_CI}
       AND ci.id NOT IN (
         SELECT a.content_item_id
           FROM action a
          WHERE a.user_id = ${userId}
            AND a.occurred_at > now() - (INTERVAL '1 day' * ${MOCK_ANTI_REPEAT_DAYS})
       )
  `);

  return rows.rows.map((r) => ({
    contentItemId: String(r.content_item_id),
    contentItemVersionId: String(r.content_item_version_id),
    difficultyBand: r.difficulty_band as EligibleItem["difficultyBand"],
    primaryTopicId: String(r.primary_topic_id),
    level1GroupId: String(r.level1_group_id),
  }));
}

function shuffle<T>(arr: T[]): T[] {
  // Fisher-Yates; deterministic only by Math.random.
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

type Bucket = EligibleItem[];

/**
 * Internal helper exposed for unit testing. Pure function on a pre-fetched
 * eligible pool. Returns the selection plus the count of items that came
 * from the 'unrated' fallback.
 */
export function stratifyAndCap(
  eligible: EligibleItem[],
  targetTotal = MOCK_TOTAL_QUESTIONS,
  capPerGroup = MOCK_TOPIC_GROUP_CAP,
): { questions: SelectedMockQuestion[]; substitutionCount: number } {
  const buckets: Record<EligibleItem["difficultyBand"], Bucket> = {
    easy: [],
    medium: [],
    hard: [],
    unrated: [],
  };
  for (const it of eligible) buckets[it.difficultyBand].push(it);
  for (const k of Object.keys(buckets) as Array<keyof typeof buckets>) {
    buckets[k] = shuffle(buckets[k]);
  }

  const groupCount: Record<string, number> = {};
  const out: SelectedMockQuestion[] = [];
  let substitutionCount = 0;

  // drawN: pull `n` from `primary` then fall back to `unrated`, respecting
  // the per-group cap. Items that would exceed cap are skipped — leaving
  // shortfalls is fine; the next band fills the gap from its own pool.
  const drawN = (primary: Bucket, n: number, fromUnrated: Bucket): number => {
    let drawn = 0;
    for (const src of [primary, fromUnrated]) {
      let i = 0;
      while (drawn < n && i < src.length) {
        const item = src[i]!;
        if ((groupCount[item.level1GroupId] ?? 0) >= capPerGroup) {
          i++;
          continue;
        }
        out.push(item);
        groupCount[item.level1GroupId] = (groupCount[item.level1GroupId] ?? 0) + 1;
        if (src === fromUnrated) substitutionCount += 1;
        // Remove from the source so we don't redraw.
        src.splice(i, 1);
        drawn += 1;
      }
      if (drawn >= n) break;
    }
    return drawn;
  };

  // Round 1: fill targets band-by-band with primary then unrated fallback.
  drawN(buckets.easy, TARGET_BY_BAND.easy, buckets.unrated);
  drawN(buckets.medium, TARGET_BY_BAND.medium, buckets.unrated);
  drawN(buckets.hard, TARGET_BY_BAND.hard, buckets.unrated);

  // Round 2: if we're still short of targetTotal (sparse pool), top up from
  // any remaining items in any band, still capped per group.
  if (out.length < targetTotal) {
    const leftovers = shuffle([
      ...buckets.easy,
      ...buckets.medium,
      ...buckets.hard,
      ...buckets.unrated,
    ]);
    for (const item of leftovers) {
      if (out.length >= targetTotal) break;
      if ((groupCount[item.level1GroupId] ?? 0) >= capPerGroup) continue;
      out.push(item);
      groupCount[item.level1GroupId] = (groupCount[item.level1GroupId] ?? 0) + 1;
      if (item.difficultyBand === "unrated") substitutionCount += 1;
    }
  }

  return { questions: shuffle(out), substitutionCount };
}

export async function selectMockQuestions(
  userId: string,
  module: Module,
): Promise<MockSelectionResult> {
  const eligible = await fetchEligibleItems(userId, module);
  const poolSize = eligible.length;
  const { questions, substitutionCount } = stratifyAndCap(eligible);
  return {
    questions,
    substitutionCount,
    poolSize,
    poolExhausted: poolSize < MOCK_TOTAL_QUESTIONS,
  };
}

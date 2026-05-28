// Topic-level insights aggregated across EVERY context (diagnostic, mock,
// practice, review). Server-side: one grouped query against `action` joined
// to `content_item.primary_topic_id`, scoped to the user, windowed to the
// trailing 30 days so stale data doesn't bias the picture.
//
// Used by the dashboard's "Topic insights" section. Updates after every
// session because every Action row contributes.
import { sql } from "drizzle-orm";
import { db } from "@/db";

// Match readiness's window. If we ever drift the readiness window, drift
// this one too — the dashboard's "Readiness" and "Topic insights"
// sections should explain the same 30 days of activity.
export const TOPIC_INSIGHTS_WINDOW_DAYS = 30;

// Single-attempt topics are surfaced too — students want to see every
// question they touched. The UI dims accuracy color for low-n topics.
export const TOPIC_INSIGHTS_MIN_ATTEMPTS = 1;

// Max rows surfaced per side of the dashboard card. Generous so a 25-question
// practice run that spreads across many topics shows them all.
export const TOPIC_INSIGHTS_VISIBLE = 25;

// Topics scoring at or above this are "going well"; below are "needs work".
// 2/3 matches the green/amber boundary in TopicInsightsSection's color tone.
export const TOPIC_INSIGHTS_STRONG_THRESHOLD = 2 / 3;

export type TopicInsight = {
  topicId: string;
  slug: string;
  name: string;
  module: string;
  attempted: number;
  correct: number;
  wrong: number;
  abandoned: number;
  accuracy: number; // correct / attempted
  lastAttemptedAt: string; // ISO
};

export type TopicInsightsSummary = {
  weakest: TopicInsight[];
  strongest: TopicInsight[];
  totalQualifyingTopics: number;
  totalActions: number;
  windowDays: number;
};

type Row = {
  topic_id: string;
  slug: string;
  name: string;
  module: string;
  attempted: string;
  correct: string;
  wrong: string;
  abandoned: string;
  last_attempted_at: Date | string;
};

/**
 * Pure transform: raw grouped rows → summary with weakest/strongest lists.
 * Exported for unit testing — production callers use loadTopicInsightsForUser.
 */
export function summarizeTopicInsights(rawRows: Row[]): TopicInsightsSummary {
  const insights: TopicInsight[] = rawRows
    .map((r) => {
      const attempted = Number(r.attempted);
      const correct = Number(r.correct);
      const wrong = Number(r.wrong);
      const abandoned = Number(r.abandoned);
      return {
        topicId: r.topic_id,
        slug: r.slug,
        name: r.name,
        module: r.module,
        attempted,
        correct,
        wrong,
        abandoned,
        accuracy: attempted === 0 ? 0 : correct / attempted,
        lastAttemptedAt:
          r.last_attempted_at instanceof Date
            ? r.last_attempted_at.toISOString()
            : new Date(r.last_attempted_at).toISOString(),
      };
    })
    .filter((i) => i.attempted >= TOPIC_INSIGHTS_MIN_ATTEMPTS);

  const totalActions = insights.reduce((s, i) => s + i.attempted, 0);

  // Partition by accuracy band instead of top-N: every topic the student
  // touched lands in exactly one column. Worst-of-worst sorts first in
  // "needs work"; best-of-best sorts first in "going well". Tiebreak by
  // attempted desc (more data → more confident).
  const weakest = insights
    .filter((i) => i.accuracy < TOPIC_INSIGHTS_STRONG_THRESHOLD)
    .sort((a, b) => a.accuracy - b.accuracy || b.attempted - a.attempted)
    .slice(0, TOPIC_INSIGHTS_VISIBLE);

  const strongest = insights
    .filter((i) => i.accuracy >= TOPIC_INSIGHTS_STRONG_THRESHOLD)
    .sort((a, b) => b.accuracy - a.accuracy || b.attempted - a.attempted)
    .slice(0, TOPIC_INSIGHTS_VISIBLE);

  return {
    weakest,
    strongest,
    totalQualifyingTopics: insights.length,
    totalActions,
    windowDays: TOPIC_INSIGHTS_WINDOW_DAYS,
  };
}

export async function loadTopicInsightsForUser(
  userId: string,
): Promise<TopicInsightsSummary> {
  const rows = await db.execute(sql`
    SELECT t.id          AS topic_id,
           t.slug        AS slug,
           t.name        AS name,
           ci.module::text AS module,
           count(*)::int                                              AS attempted,
           count(*) FILTER (
             WHERE a.outcome_classification IN ('correct_fast', 'correct_slow')
           )::int                                                     AS correct,
           count(*) FILTER (
             WHERE a.outcome_classification IN ('wrong_fast', 'wrong_slow')
           )::int                                                     AS wrong,
           count(*) FILTER (
             WHERE a.outcome_classification NOT IN (
               'correct_fast', 'correct_slow', 'wrong_fast', 'wrong_slow'
             )
           )::int                                                     AS abandoned,
           max(a.occurred_at)                                          AS last_attempted_at
      FROM action a
      JOIN content_item ci ON ci.id = a.content_item_id
      JOIN topic t          ON t.id = ci.primary_topic_id
     WHERE a.user_id = ${userId}
       AND a.occurred_at > now() - (INTERVAL '1 day' * ${TOPIC_INSIGHTS_WINDOW_DAYS})
     GROUP BY t.id, t.slug, t.name, ci.module
  `);

  return summarizeTopicInsights(rows.rows as unknown as Row[]);
}

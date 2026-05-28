// Stage F.5 — server: hydrate one completed session into the shape the
// /sessions/[sessionId] page needs. Per-question detail: question body,
// options, the student's choice, the correct choice, time + target,
// classification, explanations.
import { sql } from "drizzle-orm";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { contentSessions } from "@/db/schema/sessions";
import type { ContentOption } from "@/db/schema/content";
import type { Module, OutcomeClassification } from "@/db/enums";

export type SessionReviewAction = {
  actionId: string;
  occurredAt: Date;
  classification: OutcomeClassification;
  selectedOptionIndex: number | null;
  timeSpentSeconds: number;
  wasWithinTarget: boolean;
  questionBody: string;
  questionImagePath: string | null;
  /** Stage H — composite options-image URL when the question's answer
   *  choices were authored as a single table image. Null otherwise. */
  optionsTableImagePath: string | null;
  options: ContentOption[];
  correctOptionIndex: number | null;
  explanationFast: string | null;
  explanationFull: string | null;
  explanationTraps: string | null;
  targetSeconds: number;
  topicName: string | null;
  topicSlug: string | null;
  // Stage H — rich per-question metadata surfaced in the review UI.
  difficultyBand: "easy" | "medium" | "hard" | "unrated" | null;
  calculatorRisk: "none" | "low" | "medium" | "high" | null;
  guessEliminability: "easy" | "medium" | "hard" | "na" | null;
  jeeOverlap: "full" | "partial" | "none" | "na" | null;
  ibOverlap: "full" | "partial" | "none" | "na" | null;
  aLevelOverlap: "full" | "partial" | "none" | "na" | null;
};

export type SessionReviewHeader = {
  id: string;
  userId: string;
  context: "pacing_trainer" | "mock" | "diagnostic" | "drill";
  module: Module | null;
  startedAt: Date;
  completedAt: Date | null;
  sessionStatus:
    | "in_progress"
    | "paused"
    | "submitted"
    | "expired"
    | "abandoned";
  rawScore: number | null;
  readinessEstimateLow: number | null;
  readinessEstimateHigh: number | null;
  readinessConfidence: "low" | "medium" | "high" | null;
};

export type SessionReviewData = {
  header: SessionReviewHeader;
  actions: SessionReviewAction[];
  classificationCounts: Partial<Record<OutcomeClassification, number>>;
};

/**
 * Load a session's review payload. Returns null if not found OR not owned
 * by the given user. In-progress sessions return their header but the
 * caller is responsible for deciding whether to render — Stage F.5 routes
 * 403 those at the page level.
 */
export async function loadSessionReview(
  sessionId: string,
  userId: string,
  classificationFilter?: OutcomeClassification,
): Promise<SessionReviewData | null> {
  const sessionRows = await db
    .select()
    .from(contentSessions)
    .where(eq(contentSessions.id, sessionId))
    .limit(1);
  const sess = sessionRows[0];
  if (!sess) return null;
  if (sess.userId !== userId) return null;

  const header: SessionReviewHeader = {
    id: sess.id,
    userId: sess.userId,
    context: sess.context as SessionReviewHeader["context"],
    module: (sess.module ?? null) as Module | null,
    startedAt: sess.startedAt,
    completedAt: sess.completedAt,
    sessionStatus: sess.sessionStatus as SessionReviewHeader["sessionStatus"],
    rawScore: sess.rawScore,
    readinessEstimateLow: sess.readinessEstimateLow,
    readinessEstimateHigh: sess.readinessEstimateHigh,
    readinessConfidence: (sess.readinessConfidence ?? null) as
      | "low"
      | "medium"
      | "high"
      | null,
  };

  // Classification counts for filter UI (always all-rows; the filter
  // narrows the displayed list, not the counts).
  const countRows = await db.execute(sql`
    SELECT outcome_classification, count(*)::int AS n
      FROM action
     WHERE context_session_id = ${sessionId}
     GROUP BY outcome_classification
  `);
  const classificationCounts: Partial<Record<OutcomeClassification, number>> = {};
  for (const r of countRows.rows) {
    classificationCounts[
      String(r.outcome_classification) as OutcomeClassification
    ] = Number(r.n);
  }

  const filterClause = classificationFilter
    ? sql`AND a.outcome_classification = ${classificationFilter}`
    : sql``;
  const rows = await db.execute(sql`
    SELECT a.id                       AS action_id,
           a.occurred_at               AS occurred_at,
           a.outcome_classification    AS classification,
           a.selected_option_index     AS selected_option_index,
           a.time_spent_seconds        AS time_spent_seconds,
           a.was_within_target         AS was_within_target,
           civ.question_body           AS question_body,
           civ.question_image_path     AS question_image_path,
           civ.options_table_image_path AS options_table_image_path,
           civ.options                 AS options,
           civ.correct_option_index    AS correct_option_index,
           civ.explanation_fast        AS explanation_fast,
           civ.explanation_full        AS explanation_full,
           civ.explanation_traps       AS explanation_traps,
           civ.target_seconds          AS target_seconds,
           t.name                      AS topic_name,
           t.slug                      AS topic_slug,
           ci.difficulty_band          AS difficulty_band,
           ci.calculator_risk          AS calculator_risk,
           ci.guess_eliminability      AS guess_eliminability,
           ci.jee_overlap              AS jee_overlap,
           ci.ib_overlap               AS ib_overlap,
           ci.a_level_overlap          AS a_level_overlap
      FROM action a
      JOIN content_item_version civ ON civ.id = a.content_item_version_id
      JOIN content_item ci          ON ci.id  = a.content_item_id
      LEFT JOIN topic t             ON t.id   = ci.primary_topic_id
     WHERE a.context_session_id = ${sessionId}
       ${filterClause}
     ORDER BY a.occurred_at ASC
  `);

  const actions: SessionReviewAction[] = rows.rows.map((r) => ({
    actionId: String(r.action_id),
    occurredAt: new Date(String(r.occurred_at)),
    classification: String(r.classification) as OutcomeClassification,
    selectedOptionIndex:
      r.selected_option_index === null ? null : Number(r.selected_option_index),
    timeSpentSeconds: Number(r.time_spent_seconds),
    wasWithinTarget: Boolean(r.was_within_target),
    questionBody: String(r.question_body),
    questionImagePath: r.question_image_path ? String(r.question_image_path) : null,
    optionsTableImagePath: r.options_table_image_path
      ? String(r.options_table_image_path)
      : null,
    options: (r.options as ContentOption[] | null) ?? [],
    correctOptionIndex:
      r.correct_option_index === null ? null : Number(r.correct_option_index),
    explanationFast: r.explanation_fast === null ? null : String(r.explanation_fast),
    explanationFull: r.explanation_full === null ? null : String(r.explanation_full),
    explanationTraps:
      r.explanation_traps === null ? null : String(r.explanation_traps),
    targetSeconds: Number(r.target_seconds),
    topicName: r.topic_name === null ? null : String(r.topic_name),
    topicSlug: r.topic_slug === null ? null : String(r.topic_slug),
    difficultyBand:
      r.difficulty_band == null
        ? null
        : (String(r.difficulty_band) as SessionReviewAction["difficultyBand"]),
    calculatorRisk:
      r.calculator_risk == null
        ? null
        : (String(r.calculator_risk) as SessionReviewAction["calculatorRisk"]),
    guessEliminability:
      r.guess_eliminability == null
        ? null
        : (String(r.guess_eliminability) as SessionReviewAction["guessEliminability"]),
    jeeOverlap:
      r.jee_overlap == null
        ? null
        : (String(r.jee_overlap) as SessionReviewAction["jeeOverlap"]),
    ibOverlap:
      r.ib_overlap == null
        ? null
        : (String(r.ib_overlap) as SessionReviewAction["ibOverlap"]),
    aLevelOverlap:
      r.a_level_overlap == null
        ? null
        : (String(r.a_level_overlap) as SessionReviewAction["aLevelOverlap"]),
  }));

  return { header, actions, classificationCounts };
}

// Stage H — admin-only single-question preview. Loads content_item +
// current version + primary-topic and renders through QuestionCard exactly
// as it appears in session review. No DB action is created — a synthetic
// SessionReviewAction is built in-process for the render only.
import Link from "next/link";
import { notFound } from "next/navigation";
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { QuestionCard } from "@/components/question-card";
import type { ContentOption } from "@/db/schema/content";
import type { SessionReviewAction } from "@/lib/sessions/load-session-review";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

type Row = {
  external_id: string;
  module: string;
  difficulty_band: string | null;
  calculator_risk: string | null;
  guess_eliminability: string | null;
  jee_overlap: string | null;
  ib_overlap: string | null;
  a_level_overlap: string | null;
  question_body: string;
  question_image_path: string | null;
  options_table_image_path: string | null;
  options: ContentOption[];
  correct_option_index: number | null;
  explanation_fast: string | null;
  explanation_full: string | null;
  explanation_traps: string | null;
  target_seconds: number;
  topic_name: string | null;
  topic_slug: string | null;
};

export default async function UiKitQuestionPreview({
  params,
}: {
  params: Promise<{ externalId: string }>;
}) {
  const cu = await requireUser();
  if (cu.user.role !== "admin") notFound();
  const { externalId } = await params;

  const rows = (
    await db.execute(sql`
      SELECT ci.external_id,
             ci.module::text          AS module,
             ci.difficulty_band       AS difficulty_band,
             ci.calculator_risk       AS calculator_risk,
             ci.guess_eliminability   AS guess_eliminability,
             ci.jee_overlap           AS jee_overlap,
             ci.ib_overlap            AS ib_overlap,
             ci.a_level_overlap       AS a_level_overlap,
             civ.question_body        AS question_body,
             civ.question_image_path  AS question_image_path,
             civ.options_table_image_path AS options_table_image_path,
             civ.options              AS options,
             civ.correct_option_index AS correct_option_index,
             civ.explanation_fast     AS explanation_fast,
             civ.explanation_full     AS explanation_full,
             civ.explanation_traps    AS explanation_traps,
             civ.target_seconds       AS target_seconds,
             t.name                   AS topic_name,
             t.slug                   AS topic_slug
        FROM content_item ci
        JOIN content_item_version civ ON civ.id = ci.current_version_id
        LEFT JOIN topic t             ON t.id   = ci.primary_topic_id
       WHERE ci.external_id = ${externalId}
       LIMIT 1
    `)
  ).rows as unknown as Row[];

  const r = rows[0];
  if (!r) notFound();

  // Build a synthetic SessionReviewAction. We pretend the student answered
  // the correct option (so the "correct" highlight is visible). For a real
  // post-attempt rendering this comes from the action row.
  const action: SessionReviewAction = {
    actionId: "preview",
    occurredAt: new Date(),
    classification: "correct_fast",
    selectedOptionIndex: r.correct_option_index,
    timeSpentSeconds: Math.min(r.target_seconds, 45),
    wasWithinTarget: true,
    questionBody: r.question_body,
    questionImagePath: r.question_image_path,
    optionsTableImagePath: r.options_table_image_path,
    options: r.options ?? [],
    correctOptionIndex: r.correct_option_index,
    explanationFast: r.explanation_fast,
    explanationFull: r.explanation_full,
    explanationTraps: r.explanation_traps,
    targetSeconds: r.target_seconds,
    topicName: r.topic_name,
    topicSlug: r.topic_slug,
    difficultyBand: r.difficulty_band as SessionReviewAction["difficultyBand"],
    calculatorRisk: r.calculator_risk as SessionReviewAction["calculatorRisk"],
    guessEliminability: r.guess_eliminability as SessionReviewAction["guessEliminability"],
    jeeOverlap: r.jee_overlap as SessionReviewAction["jeeOverlap"],
    ibOverlap: r.ib_overlap as SessionReviewAction["ibOverlap"],
    aLevelOverlap: r.a_level_overlap as SessionReviewAction["aLevelOverlap"],
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-6 flex items-baseline justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
            Internal preview
          </p>
          <h1 className="mt-1 font-mono text-2xl font-semibold text-text">
            {r.external_id}
          </h1>
          {r.topic_name ? (
            <p className="mt-1 text-sm text-text-muted">{r.topic_name}</p>
          ) : null}
        </div>
        <Button asChild variant="outline" size="sm">
          <Link href="/internal/ui-kit/q">← Back to list</Link>
        </Button>
      </header>

      <QuestionCard action={action} index={1} />

      <p className="mt-4 text-xs text-text-muted">
        Note: this renders the question via the live <code>QuestionCard</code>{" "}
        component. The “your answer” / “correct” highlights here are
        synthesised (the preview pretends the student answered correctly) so
        you can see how the card looks post-attempt.
      </p>
    </main>
  );
}

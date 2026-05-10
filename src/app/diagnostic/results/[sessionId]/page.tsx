import { notFound } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentSessions } from "@/db/schema/sessions";
import { diagnosticSubmissions } from "@/db/schema/diagnostic";
import type { DiagnosticResult } from "@/db/schema/diagnostic";
import {
  formatModuleRangeCopy,
  computeDiagnosticResult,
  type ResultActionInput,
} from "@/lib/diagnostic/compute-result";
import type { SessionStateDoc } from "@/db/schema/sessions";
import { EmailCaptureForm } from "./EmailCaptureForm";

type Props = { params: Promise<{ sessionId: string }> };

const MODULE_LABEL: Record<string, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

async function loadOrComputeResult(
  sessionId: string,
): Promise<{ result: DiagnosticResult; perModuleN: Record<string, number> } | null> {
  // If a submission row already exists, prefer its stored result.
  const subs = await db
    .select({ resultSummary: diagnosticSubmissions.resultSummary })
    .from(diagnosticSubmissions)
    .where(eq(diagnosticSubmissions.diagnosticSessionId, sessionId))
    .limit(1);

  // Compute per-module N from the action rows attached to this session.
  const sessionRows = await db
    .select()
    .from(contentSessions)
    .where(eq(contentSessions.id, sessionId))
    .limit(1);
  const sessRow = sessionRows[0];
  if (!sessRow) return null;
  const state = sessRow.state as unknown as SessionStateDoc;
  const itemRows = await db.execute(sql`
    SELECT id, module::text AS module FROM content_item
     WHERE id = ANY(${sql.raw(`ARRAY[${state.questions.map((q) => `'${q.content_item_id}'`).join(",")}]::uuid[]`)})
  `);
  const moduleByItem: Record<string, string> = {};
  for (const r of itemRows.rows) moduleByItem[String(r.id)] = String(r.module);
  const perModuleN: Record<string, number> = {};
  for (const q of state.questions) {
    const m = moduleByItem[q.content_item_id];
    if (m) perModuleN[m] = (perModuleN[m] ?? 0) + 1;
  }

  if (subs[0]) {
    return { result: subs[0].resultSummary as DiagnosticResult, perModuleN };
  }

  // Pre-submit: compute on the fly from the in-progress state.questions
  // (the user hasn't entered their email yet, so no Action rows exist).
  // Cross-reference each question against its content_item + version to
  // derive the same fields submitDiagnostic would write.
  const itemDetailsRows = await db.execute(sql`
    SELECT ci.id              AS content_item_id,
           ci.module::text    AS module,
           ci.difficulty_band AS difficulty_band,
           ci.primary_topic_id AS primary_topic_id,
           civ.id             AS content_item_version_id,
           civ.target_seconds AS target_seconds,
           civ.correct_option_index AS correct_option_index
      FROM content_item ci
      JOIN content_item_version civ ON civ.content_item_id = ci.id
     WHERE civ.id = ANY(${sql.raw(`ARRAY[${state.questions.map((q) => `'${q.content_item_version_id}'`).join(",")}]::uuid[]`)})
  `);
  const detailsByVersion: Record<
    string,
    {
      module: string;
      difficultyBand: string;
      primaryTopicId: string | null;
      targetSeconds: number;
      correctOptionIndex: number | null;
    }
  > = {};
  for (const r of itemDetailsRows.rows) {
    detailsByVersion[String(r.content_item_version_id)] = {
      module: String(r.module),
      difficultyBand: String(r.difficulty_band),
      primaryTopicId: r.primary_topic_id ? String(r.primary_topic_id) : null,
      targetSeconds: Number(r.target_seconds),
      correctOptionIndex:
        r.correct_option_index === null ? null : Number(r.correct_option_index),
    };
  }

  // Topic level-1 lookup via recursive CTE.
  const topicIds = Array.from(
    new Set(
      Object.values(detailsByVersion)
        .map((d) => d.primaryTopicId)
        .filter(Boolean) as string[],
    ),
  );
  const topicRows = topicIds.length === 0 ? { rows: [] as Record<string, unknown>[] } : await db.execute(sql`
    WITH RECURSIVE up AS (
      SELECT id, parent_id, level, name, slug FROM topic
       WHERE id = ANY(${sql.raw(`ARRAY[${topicIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})
      UNION ALL
      SELECT t.id, t.parent_id, t.level, t.name, t.slug
        FROM topic t
        JOIN up ON up.parent_id = t.id
    )
    SELECT * FROM up
  `);
  const topicById: Record<
    string,
    { parentId: string | null; level: number; name: string; slug: string }
  > = {};
  for (const t of topicRows.rows) {
    topicById[String(t.id)] = {
      parentId: t.parent_id ? String(t.parent_id) : null,
      level: Number(t.level),
      name: String(t.name),
      slug: String(t.slug),
    };
  }
  function level1For(topicId: string | null) {
    if (!topicId) return { name: null, slug: null };
    let cur = topicById[topicId];
    while (cur && cur.level > 1 && cur.parentId) cur = topicById[cur.parentId];
    if (!cur) return { name: null, slug: null };
    return { name: cur.name, slug: cur.slug };
  }

  const inputs: ResultActionInput[] = state.questions.map((q) => {
    const d = detailsByVersion[q.content_item_version_id];
    if (!d) {
      return {
        module: "m1",
        difficultyBand: "unrated" as const,
        outcomeClassification: "unanswered",
        timeSpentSeconds: q.time_spent_seconds,
        targetSeconds: 60,
        primaryTopicLevel1Slug: null,
        primaryTopicLevel1Name: null,
      };
    }
    const lvl1 = level1For(d.primaryTopicId);
    let cls: string;
    if (q.selected_option_index === null) cls = "unanswered";
    else if (q.selected_option_index === d.correctOptionIndex) {
      cls = q.time_spent_seconds <= d.targetSeconds ? "correct_fast" : "correct_slow";
    } else {
      cls = q.time_spent_seconds <= d.targetSeconds ? "wrong_fast" : "wrong_slow";
    }
    return {
      module: d.module,
      difficultyBand: d.difficultyBand as ResultActionInput["difficultyBand"],
      outcomeClassification: cls,
      timeSpentSeconds: q.time_spent_seconds,
      targetSeconds: d.targetSeconds,
      primaryTopicLevel1Slug: lvl1.slug,
      primaryTopicLevel1Name: lvl1.name,
    };
  });
  const result = computeDiagnosticResult(inputs);
  return { result, perModuleN };
}

export default async function DiagnosticResultsPage({ params }: Props) {
  const { sessionId } = await params;
  const r = await loadOrComputeResult(sessionId);
  if (!r) notFound();

  const { result, perModuleN } = r;

  return (
    <div>
      <h2 className="text-xl font-semibold">Your diagnostic result</h2>
      <p className="mt-1 text-sm text-gray-700">
        Range estimates with explicit confidence labels — never a single point
        score. Sample sizes are small, so confidence is honest.
      </p>

      <section className="mt-4 space-y-2" data-testid="diag-results">
        {result.modules_assessed.map((m) => (
          <p
            key={m}
            data-testid={`diag-module-${m}`}
            className="rounded border border-gray-300 bg-white p-3 text-sm"
          >
            <strong>{MODULE_LABEL[m] ?? m}:</strong>{" "}
            {formatModuleRangeCopy(
              m,
              perModuleN[m] ?? 0,
              result.per_module_estimated_range[m]!,
              result.per_module_confidence[m]!,
            )}
          </p>
        ))}
      </section>

      <section className="mt-4 rounded border border-gray-300 bg-white p-3 text-sm">
        <p>
          <strong>Strongest module:</strong> {MODULE_LABEL[result.strongest_module] ?? result.strongest_module}
        </p>
        <p>
          <strong>Weakest module:</strong> {MODULE_LABEL[result.weakest_module] ?? result.weakest_module}
        </p>
        <p>
          <strong>Pacing:</strong> {result.pacing_summary}
        </p>
        {result.recommended_focus_topics.length > 0 && (
          <p>
            <strong>Suggested focus:</strong>{" "}
            {result.recommended_focus_topics.join(", ")}
          </p>
        )}
      </section>

      <section className="mt-6 rounded border border-gray-300 bg-white p-4 text-sm">
        <h3 className="font-medium">Save your result</h3>
        <p className="text-gray-700">
          We&rsquo;ll email it to you. Create an account to see deeper analysis
          and track changes over time.
        </p>
        <EmailCaptureForm />
      </section>
    </div>
  );
}

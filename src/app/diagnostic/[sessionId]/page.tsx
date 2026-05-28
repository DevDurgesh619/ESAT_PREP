import { redirect, notFound } from "next/navigation";
import { cookies } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { contentSessions } from "@/db/schema/sessions";
import type { SessionStateDoc } from "@/db/schema/sessions";
import type { ContentOption } from "@/db/schema/content";
import { DiagnosticRunner } from "./DiagnosticRunner";

type Props = { params: Promise<{ sessionId: string }> };

export default async function DiagnosticSessionPage({ params }: Props) {
  const { sessionId } = await params;
  const c = await cookies();
  if (c.get("dx_session")?.value !== sessionId) {
    redirect("/diagnostic/start");
  }

  const rows = await db
    .select()
    .from(contentSessions)
    .where(eq(contentSessions.id, sessionId))
    .limit(1);
  const row = rows[0];
  if (!row) notFound();
  if (row.context !== "diagnostic") notFound();
  if (row.sessionStatus !== "in_progress") {
    redirect(`/diagnostic/results/${sessionId}`);
  }

  const state = row.state as unknown as SessionStateDoc;

  // Bulk fetch every version we need.
  const versionIds = state.questions.map((q) => q.content_item_version_id);
  const versions = await db.execute(sql`
    SELECT id, question_body, question_image_path, options_table_image_path,
           options, target_seconds
      FROM content_item_version
     WHERE id = ANY(${sql.raw(`ARRAY[${versionIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})
  `);
  const versionsById: Record<
    string,
    {
      questionBody: string;
      questionImagePath: string | null;
      optionsTableImagePath: string | null;
      options: ContentOption[];
      targetSeconds: number;
    }
  > = {};
  for (const v of versions.rows) {
    versionsById[String(v.id)] = {
      questionBody: String(v.question_body),
      questionImagePath: v.question_image_path ? String(v.question_image_path) : null,
      optionsTableImagePath: v.options_table_image_path
        ? String(v.options_table_image_path)
        : null,
      options: v.options as ContentOption[],
      targetSeconds: Number(v.target_seconds),
    };
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      <DiagnosticRunner
        sessionId={sessionId}
        initialState={state}
        versionsById={versionsById}
      />
    </main>
  );
}

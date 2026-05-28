import { redirect, notFound } from "next/navigation";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireUser } from "@/lib/session";
import { loadMockSession } from "@/lib/mock/mock-session";
import type { ContentOption } from "@/db/schema/content";
import { MockRunner } from "./MockRunner";

type Props = { params: Promise<{ sessionId: string }> };

export default async function MockSessionPage({ params }: Props) {
  const { sessionId } = await params;
  const cu = await requireUser();

  const sess = await loadMockSession(sessionId).catch(() => null);
  if (!sess) notFound();
  if (sess.userId !== cu.user.id) redirect("/mock/start");

  if (sess.status !== "in_progress") {
    redirect(`/mock/results/${sessionId}`);
  }

  // Bulk fetch every version + item the runner might need to render.
  const versionIds = sess.state.questions.map((q) => q.content_item_version_id);
  const versions = await db.execute(sql`
    SELECT civ.id,
           civ.question_body,
           civ.question_image_path,
           civ.options_table_image_path,
           civ.options,
           civ.target_seconds,
           civ.content_item_id,
           ci.module
      FROM content_item_version civ
      JOIN content_item ci ON ci.id = civ.content_item_id
     WHERE civ.id = ANY(${sql.raw(`ARRAY[${versionIds.map((id) => `'${id}'`).join(",")}]::uuid[]`)})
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
    <MockRunner
      sessionId={sessionId}
      initialState={sess.state}
      versionsById={versionsById}
    />
  );
}

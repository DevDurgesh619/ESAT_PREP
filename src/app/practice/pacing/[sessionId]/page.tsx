import { redirect, notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { contentItemVersions } from "@/db/schema/content";
import { requireUser } from "@/lib/session";
import { loadTrainerSession } from "@/lib/practice/trainer";
import { getHardStopGraceSeconds } from "@/lib/timing/target-seconds";
import { PacingRunner } from "./PacingRunner";

type Props = { params: Promise<{ sessionId: string }> };

export default async function PacingSessionPage({ params }: Props) {
  const { sessionId } = await params;
  const cu = await requireUser();

  const sess = await loadTrainerSession(sessionId).catch(() => null);
  if (!sess) notFound();
  if (sess.userId !== cu.user.id) redirect("/practice/pacing/start");
  if (sess.status === "submitted") redirect(`/practice/pacing/results/${sessionId}`);

  const idx = sess.state.currentQuestionIndex;
  const q = sess.state.questions[idx];
  if (!q) redirect(`/practice/pacing/results/${sessionId}`);

  const versionRows = await db
    .select()
    .from(contentItemVersions)
    .where(eq(contentItemVersions.id, q.contentItemVersionId))
    .limit(1);
  const version = versionRows[0];
  if (!version) notFound();

  return (
    <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 lg:px-8">
      <PacingRunner
        sessionId={sessionId}
        questionIndex={idx}
        totalQuestions={sess.state.totalQuestions}
        module={sess.state.module}
        targetSeconds={version.targetSeconds}
        hardStopGraceSeconds={getHardStopGraceSeconds()}
        questionBody={version.questionBody}
        questionImagePath={version.questionImagePath}
        optionsTableImagePath={version.optionsTableImagePath}
        options={version.options.map((o) => ({
          index: o.index,
          body: o.body,
          image_path: o.image_path ?? null,
        }))}
      />
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { contentItems, contentItemVersions } from "@/db/schema/content";
import { topics } from "@/db/schema/topics";
import {
  CONTENT_ITEM_STATUSES,
  VALID_RIGHTS_REVIEW_STATUSES,
} from "@/db/enums";
import { flipRightsReviewStatus, flipStatus } from "./actions";

type Props = { params: Promise<{ id: string }> };

export default async function AdminContentDetailPage({ params }: Props) {
  const { id } = await params;
  const itemRows = await db
    .select()
    .from(contentItems)
    .where(eq(contentItems.id, id))
    .limit(1);
  const item = itemRows[0];
  if (!item) notFound();

  const versions = await db
    .select()
    .from(contentItemVersions)
    .where(eq(contentItemVersions.contentItemId, id))
    .orderBy(desc(contentItemVersions.versionNumber));

  const current = versions.find((v) => v.isCurrent) ?? versions[0];

  const primaryTopic = await db
    .select({ slug: topics.slug, name: topics.name })
    .from(topics)
    .where(eq(topics.id, item.primaryTopicId))
    .limit(1);

  return (
    <div>
      <div className="text-sm text-gray-600">
        <Link href="/admin/content" className="underline">← Back to list</Link>
      </div>
      <h2 className="mt-2 text-xl font-semibold">
        {item.externalId ?? "(no external id)"}
      </h2>

      <section className="mt-4 grid grid-cols-2 gap-3 rounded border border-gray-300 bg-white p-4 text-sm">
        <Field label="Module">{item.module}</Field>
        <Field label="Status" testId={`detail-status-${item.externalId}`}>
          {item.status}
        </Field>
        <Field label="Rights review" testId={`detail-rights-${item.externalId}`}>
          {item.rightsReviewStatus}
        </Field>
        <Field label="Difficulty">{item.difficultyBand}</Field>
        <Field label="Calculator risk">{item.calculatorRisk}</Field>
        <Field label="Source">{item.source} {item.sourceYear ?? ""} {item.sourcePaperRef ?? ""}</Field>
        <Field label="License">{item.sourceLicenseStatus}</Field>
        <Field label="Primary topic">
          <code className="text-xs">{primaryTopic[0]?.slug ?? item.primaryTopicId}</code>
        </Field>
      </section>

      <section className="mt-4 rounded border border-gray-300 bg-white p-4 text-sm">
        <div className="flex flex-wrap gap-3">
          <form action={flipStatus} className="flex items-end gap-2">
            <input type="hidden" name="itemId" value={item.id} />
            <label>
              <span className="block text-xs font-medium text-gray-600">Flip status</span>
              <select name="newStatus" defaultValue={item.status}
                className="mt-1 rounded border border-gray-300 px-2 py-1">
                {CONTENT_ITEM_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <button type="submit" data-testid="flip-status"
              className="rounded bg-black px-3 py-1 text-white">Save</button>
          </form>

          <form action={flipRightsReviewStatus} className="flex items-end gap-2">
            <input type="hidden" name="itemId" value={item.id} />
            <label>
              <span className="block text-xs font-medium text-gray-600">Flip rights</span>
              <select name="newStatus" defaultValue={item.rightsReviewStatus}
                className="mt-1 rounded border border-gray-300 px-2 py-1">
                {VALID_RIGHTS_REVIEW_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <button type="submit" data-testid="flip-rights"
              className="rounded bg-black px-3 py-1 text-white">Save</button>
          </form>
        </div>
      </section>

      {current && (
        <section className="mt-4 rounded border border-gray-300 bg-white p-4 text-sm">
          <h3 className="font-medium">Current version (v{current.versionNumber})</h3>
          <pre className="mt-2 whitespace-pre-wrap text-xs">{current.questionBody}</pre>
          <ol className="mt-3 list-decimal pl-6 text-xs">
            {current.options.map((o, i) => (
              <li key={i} className={o.trap_classification === "correct" ? "font-bold" : ""}>
                <code>[{o.trap_classification}]</code> {o.body}
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-gray-600">
            Correct option index: {current.correctOptionIndex} · target_seconds {current.targetSeconds}
          </p>
        </section>
      )}

      <section className="mt-4 rounded border border-gray-300 bg-white p-4 text-sm">
        <h3 className="font-medium">Version history</h3>
        <ul className="mt-2 space-y-1 text-xs">
          {versions.map((v) => (
            <li key={v.id}>
              v{v.versionNumber}{v.isCurrent ? " (current)" : ""} · {v.createdAt.toISOString()} · {v.changeSummary}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Field({
  label, children, testId,
}: {
  label: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <div>
      <span className="block text-xs font-medium text-gray-600">{label}</span>
      <span data-testid={testId} className="text-sm">{children}</span>
    </div>
  );
}

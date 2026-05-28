import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { eq, desc } from "drizzle-orm";
import { db } from "@/db";
import { contentItems, contentItemVersions } from "@/db/schema/content";
import { topics } from "@/db/schema/topics";
import { CONTENT_ITEM_STATUSES, VALID_RIGHTS_REVIEW_STATUSES } from "@/db/enums";
import { flipRightsReviewStatus, flipStatus } from "./actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

const NATIVE_SELECT_CLASSES =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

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
      <p className="text-sm">
        <Link
          href="/admin/content"
          className="inline-flex items-center gap-1 text-text-muted hover:text-text"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to list
        </Link>
      </p>

      <header className="mt-3">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Content item
        </p>
        <h1 className="mt-1 font-mono text-2xl font-semibold tracking-tight text-text">
          {item.externalId ?? "(no external id)"}
        </h1>
      </header>

      <Card className="mt-6 gap-0">
        <div className="grid grid-cols-1 gap-x-6 gap-y-4 px-4 py-5 sm:grid-cols-2 sm:px-6 sm:py-6">
          <Field label="Module">{item.module}</Field>
          <Field label="Status" testId={`detail-status-${item.externalId}`}>
            {item.status}
          </Field>
          <Field label="Rights review" testId={`detail-rights-${item.externalId}`}>
            {item.rightsReviewStatus}
          </Field>
          <Field label="Difficulty">{item.difficultyBand}</Field>
          <Field label="Calculator risk">{item.calculatorRisk}</Field>
          <Field label="Source">
            {item.source} {item.sourceYear ?? ""} {item.sourcePaperRef ?? ""}
          </Field>
          <Field label="License">{item.sourceLicenseStatus}</Field>
          <Field label="Primary topic">
            <code className="font-mono text-xs">
              {primaryTopic[0]?.slug ?? item.primaryTopicId}
            </code>
          </Field>
        </div>
      </Card>

      <Card className="mt-4 gap-0">
        <div className="flex flex-wrap gap-4 px-4 py-5 sm:px-6 sm:py-6">
          <form action={flipStatus} className="flex items-end gap-2">
            <input type="hidden" name="itemId" value={item.id} />
            <div className="space-y-1.5">
              <Label htmlFor="flip-status-select" className="text-xs">
                Flip status
              </Label>
              <select
                id="flip-status-select"
                name="newStatus"
                defaultValue={item.status}
                className={NATIVE_SELECT_CLASSES}
              >
                {CONTENT_ITEM_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" size="sm" data-testid="flip-status">
              Save
            </Button>
          </form>

          <form action={flipRightsReviewStatus} className="flex items-end gap-2">
            <input type="hidden" name="itemId" value={item.id} />
            <div className="space-y-1.5">
              <Label htmlFor="flip-rights-select" className="text-xs">
                Flip rights
              </Label>
              <select
                id="flip-rights-select"
                name="newStatus"
                defaultValue={item.rightsReviewStatus}
                className={NATIVE_SELECT_CLASSES}
              >
                {VALID_RIGHTS_REVIEW_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <Button type="submit" size="sm" data-testid="flip-rights">
              Save
            </Button>
          </form>
        </div>
      </Card>

      {current ? (
        <Card className="mt-4 gap-0">
          <div className="px-4 py-5 sm:px-6 sm:py-6">
            <h2 className="text-sm font-semibold text-text">
              Current version (v
              <span className="tabular-nums">{current.versionNumber}</span>)
            </h2>
            <pre className="mt-3 whitespace-pre-wrap rounded-md border border-border bg-surface-muted px-3 py-2.5 text-xs text-text">
              {current.questionBody}
            </pre>
            <ol className="mt-3 list-decimal space-y-1 pl-6 text-xs">
              {current.options.map((o, i) => (
                <li
                  key={i}
                  className={o.trap_classification === "correct" ? "font-bold" : ""}
                >
                  <code className="font-mono text-text-subtle">
                    [{o.trap_classification}]
                  </code>{" "}
                  {o.body}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-text-muted">
              Correct option index:{" "}
              <span className="tabular-nums font-medium text-text">
                {current.correctOptionIndex}
              </span>{" "}
              · target_seconds{" "}
              <span className="tabular-nums font-medium text-text">
                {current.targetSeconds}
              </span>
            </p>
          </div>
        </Card>
      ) : null}

      <Card className="mt-4 gap-0">
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          <h2 className="text-sm font-semibold text-text">Version history</h2>
          <ul className="mt-3 space-y-1 text-xs text-text-muted">
            {versions.map((v) => (
              <li key={v.id}>
                v<span className="tabular-nums">{v.versionNumber}</span>
                {v.isCurrent ? (
                  <span className="ml-1 font-medium text-brand-400">(current)</span>
                ) : null}{" "}
                · {v.createdAt.toISOString()} · {v.changeSummary}
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}

function Field({
  label,
  children,
  testId,
}: {
  label: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
        {label}
      </p>
      <p data-testid={testId} className="mt-0.5 text-sm text-text">
        {children}
      </p>
    </div>
  );
}

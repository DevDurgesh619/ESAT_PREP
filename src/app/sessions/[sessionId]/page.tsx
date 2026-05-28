import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Inbox } from "lucide-react";
import { requireUser } from "@/lib/session";
import { loadSessionReview } from "@/lib/sessions/load-session-review";
import { QuestionCard } from "@/components/question-card";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import { CLASSIFICATION_DISPLAY } from "@/components/classification";
import { MODULE_LABELS } from "@/components/modules";
import { cn } from "@/lib/utils";
import type { OutcomeClassification } from "@/db/enums";

const CONTEXT_LABEL: Record<string, string> = {
  pacing_trainer: "Practice",
  mock: "Mock",
  diagnostic: "Diagnostic",
  drill: "Drill",
};

const FILTERABLE: OutcomeClassification[] = [
  "correct_fast",
  "correct_slow",
  "wrong_fast",
  "wrong_slow",
  "wrong_strategic_abandon",
  "unanswered",
];

type Props = {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ classification?: string }>;
};

export default async function SessionReviewPage({
  params,
  searchParams,
}: Props) {
  const { sessionId } = await params;
  const { classification } = await searchParams;
  const cu = await requireUser();

  const filter =
    classification && FILTERABLE.includes(classification as OutcomeClassification)
      ? (classification as OutcomeClassification)
      : undefined;

  const data = await loadSessionReview(sessionId, cu.user.id, filter);
  if (!data) notFound();

  if (data.header.sessionStatus === "in_progress") {
    return (
      <main
        className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8"
        data-testid="session-review-in-progress"
      >
        <h1 className="text-2xl font-semibold tracking-tight text-text">
          Session in progress
        </h1>
        <p className="mt-2 text-sm text-text-muted">
          You can review a session once it has been submitted or its timer
          expires. Resume the session to continue.
        </p>
        <p className="mt-6 text-sm">
          <Link
            href="/history"
            className="inline-flex items-center gap-1 font-medium text-brand-400 hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to history
          </Link>
        </p>
      </main>
    );
  }

  const ctxLabel = CONTEXT_LABEL[data.header.context] ?? data.header.context;
  const moduleName = data.header.module
    ? (MODULE_LABELS[data.header.module] ?? data.header.module)
    : null;
  const date = data.header.completedAt ?? data.header.startedAt;
  const totalCount = Object.values(data.classificationCounts).reduce(
    (s, n) => s + (n ?? 0),
    0,
  );

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
      <p className="text-sm">
        <Link
          href="/history"
          className="inline-flex items-center gap-1 text-text-muted hover:text-text"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          History
        </Link>
      </p>

      <Card className="mt-3 gap-0">
        <div className="px-4 py-5 sm:px-6 sm:py-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{ctxLabel}</Badge>
            {moduleName ? (
              <span className="text-sm font-medium text-text-muted">
                {moduleName}
              </span>
            ) : null}
            {data.header.sessionStatus === "expired" ? (
              <span className="rounded-full border border-warning-border bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
                timed out
              </span>
            ) : null}
          </div>
          <h1
            data-testid="session-review-heading"
            className="mt-2 text-2xl font-semibold tracking-tight text-text sm:text-3xl"
          >
            {ctxLabel}
            {moduleName ? ` · ${moduleName}` : ""}
          </h1>
          <p className="mt-1 text-sm text-text-muted">
            <time dateTime={date.toISOString()}>{date.toLocaleString()}</time>
            {data.header.rawScore !== null ? (
              <>
                <span className="mx-1.5 text-text-subtle">·</span>
                Raw score{" "}
                <span className="tabular-nums font-medium text-text">
                  {data.header.rawScore}
                </span>
              </>
            ) : null}
          </p>
        </div>
      </Card>

      <section
        className="mt-6 flex flex-wrap gap-1.5"
        data-testid="session-review-filters"
      >
        <FilterChip
          sessionId={sessionId}
          label="All"
          value={null}
          active={!filter}
          count={totalCount}
        />
        {FILTERABLE.map((c) => (
          <FilterChip
            key={c}
            sessionId={sessionId}
            label={CLASSIFICATION_DISPLAY[c].label}
            value={c}
            active={filter === c}
            count={data.classificationCounts[c] ?? 0}
          />
        ))}
      </section>

      {data.actions.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            icon={<Inbox className="size-6" />}
            title="No questions match this filter"
            body={
              <span data-testid="session-review-empty">
                Clear the filter to see every question in this session.
              </span>
            }
            action={
              <Link
                href={`/sessions/${sessionId}`}
                className="text-sm font-medium text-brand-400 hover:underline"
              >
                Clear filter
              </Link>
            }
          />
        </div>
      ) : (
        <ol className="mt-6 space-y-4">
          {data.actions.map((a, idx) => (
            <li key={a.actionId}>
              <QuestionCard index={idx + 1} action={a} />
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}

function FilterChip({
  sessionId,
  label,
  value,
  active,
  count,
}: {
  sessionId: string;
  label: string;
  value: OutcomeClassification | null;
  active: boolean;
  count: number;
}) {
  const href = value
    ? `/sessions/${sessionId}?classification=${value}`
    : `/sessions/${sessionId}`;
  return (
    <Link
      href={href}
      data-testid={`session-review-filter-${value ?? "all"}`}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none",
        active
          ? "border-brand-500 bg-brand-500 text-background"
          : "border-border bg-surface text-text-muted hover:border-border-strong hover:text-text",
      )}
    >
      <span>{label}</span>
      <span
        className={cn(
          "rounded-full px-1.5 py-0 text-[10px] tabular-nums",
          active ? "bg-background/20" : "bg-surface-muted text-text-subtle",
        )}
      >
        {count}
      </span>
    </Link>
  );
}

"use client";
// Dashboard "Topic insights" — per-leaf-topic accuracy aggregated across
// every Action in the trailing window (diagnostic + practice + mock +
// review). Updates after every session because every Action row feeds it.
//
// Empty state nudges the student toward the diagnostic. When data exists,
// shows two compact lists: weakest topics ("Needs work") and strongest
// topics ("Going well") — collapsed to 4 per side with a "show more" toggle.
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { TopicInsightsSummary } from "@/lib/insights/topic-insights";
import { MODULE_LABELS } from "@/components/modules";
import { Card } from "@/components/ui/card";

const INITIAL_VISIBLE = 4;

function accuracyTone(accuracy: number, attempted: number): string {
  if (attempted < 2) return "text-text-muted";
  if (accuracy < 0.34) return "text-error";
  if (accuracy < 0.67) return "text-warning";
  return "text-success";
}

function TopicList({
  title,
  topics,
  emptyCopy,
  testidPrefix,
}: {
  title: string;
  topics: TopicInsightsSummary["weakest"];
  emptyCopy: string;
  testidPrefix: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const overflow = topics.length - INITIAL_VISIBLE;
  const visible = expanded ? topics : topics.slice(0, INITIAL_VISIBLE);

  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
        {title}
      </p>
      {topics.length === 0 ? (
        <p className="mt-2 text-sm text-text-muted">{emptyCopy}</p>
      ) : (
        <>
          <ul className="mt-2 divide-y divide-border-default border-t border-border-default">
            {visible.map((t) => {
              const pct = Math.round(t.accuracy * 100);
              return (
                <li
                  key={t.topicId}
                  data-testid={`${testidPrefix}-${t.slug}`}
                  className="min-w-0 py-2.5"
                >
                  <p className="truncate text-sm font-medium text-text">
                    {t.name}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-subtle">
                    <span className="truncate">
                      {MODULE_LABELS[t.module as keyof typeof MODULE_LABELS] ??
                        t.module}
                    </span>
                    <span
                      className={`whitespace-nowrap font-semibold tabular-nums ${accuracyTone(
                        t.accuracy,
                        t.attempted,
                      )}`}
                    >
                      {t.correct}/{t.attempted}
                      <span className="ml-1 font-normal text-text-subtle">
                        ({pct}%)
                      </span>
                    </span>
                  </p>
                </li>
              );
            })}
          </ul>
          {overflow > 0 ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              data-testid={`${testidPrefix}-toggle`}
              className="mt-2 inline-flex items-center gap-1 rounded-md px-1 py-1 text-xs font-medium text-brand-300 hover:text-brand-400 hover:underline underline-offset-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              aria-expanded={expanded}
            >
              {expanded ? (
                <>
                  Show less <ChevronUp className="size-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  Show {overflow} more{" "}
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

export function TopicInsightsSection({
  summary,
}: {
  summary: TopicInsightsSummary;
}) {
  const hasData = summary.totalQualifyingTopics > 0;

  if (!hasData) {
    return (
      <Card data-testid="dashboard-topic-insights-empty" className="gap-0">
        <div className="px-4 py-4 sm:px-6 sm:py-5">
          <h3 className="text-sm font-semibold text-text">Topic insights</h3>
          <p className="mt-1 text-sm text-text-muted">
            Per-topic accuracy across your sessions. Updates after every
            practice, mock, or diagnostic.
          </p>
          <p className="mt-3 text-sm text-text-muted">
            Nothing to show yet — answer a few questions in any topic and we'll
            surface where you're sharpest and where to focus.{" "}
            <Link
              href="/diagnostic/start"
              className="font-medium text-brand-500 underline-offset-4 hover:underline"
              data-testid="dashboard-topic-insights-cta"
            >
              Start a diagnostic →
            </Link>
          </p>
        </div>
      </Card>
    );
  }

  return (
    <Card data-testid="dashboard-topic-insights" className="gap-0">
      <div className="px-4 py-4 sm:px-6 sm:py-5">
        <header className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-text">Topic insights</h3>
          <p className="text-xs text-text-subtle">
            Last {summary.windowDays} days · {summary.totalActions} attempt
            {summary.totalActions === 1 ? "" : "s"} across{" "}
            {summary.totalQualifyingTopics} topic
            {summary.totalQualifyingTopics === 1 ? "" : "s"}
          </p>
        </header>
        <div className="mt-4 grid gap-6 sm:grid-cols-2">
          <TopicList
            title="Needs work"
            topics={summary.weakest}
            emptyCopy="No weak topics yet — nice."
            testidPrefix="topic-weak"
          />
          <TopicList
            title="Going well"
            topics={summary.strongest}
            emptyCopy="Not enough data to identify strengths yet."
            testidPrefix="topic-strong"
          />
        </div>
      </div>
    </Card>
  );
}

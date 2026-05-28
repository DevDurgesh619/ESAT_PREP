import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, Info } from "lucide-react";

import { requireUser } from "@/lib/session";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

import { ClassificationBadge } from "@/components/classification-badge";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { LoadingState } from "@/components/loading-state";
import { ReadinessRangeBar } from "@/components/readiness-range-bar";
import { ReadinessCard } from "@/components/readiness-card";
import { TaskCard, type DashboardTask } from "@/components/task-card";
import { HistoryRowCard } from "@/components/history-row-card";
import { TimerPill } from "@/components/timer-pill";
import { ResultsInsight } from "@/app/ResultsInsight";
import { DiagnosticBanner } from "@/app/dashboard/DiagnosticBanner";
import { JeeFocusPanel } from "@/app/dashboard/JeeFocusPanel";
import { OUTCOME_CLASSIFICATIONS } from "@/db/enums";
import type { ReadinessResult } from "@/lib/readiness/compute-readiness";
import type { HistoryRow } from "@/lib/sessions/load-history";
import type { InsightCopy } from "@/lib/results/insights";
import type { FocusTopic } from "@/lib/readiness/focus-topics";

import { ForcedAnswerDemo } from "./ForcedAnswerDemo";

export const dynamic = "force-dynamic";

// ── Fixture data for the showcase (read-only; never DB-touching) ─────────────
const SAMPLE_READINESS: ReadinessResult[] = [
  {
    module: "m1",
    sampleSize: 22,
    rawScore: 16,
    centerScore: 6.6,
    range: { low: 6.2, high: 7.0 },
    confidence: "high",
  },
  {
    module: "phys",
    sampleSize: 11,
    rawScore: 7,
    centerScore: 5.9,
    range: { low: 5.2, high: 6.6 },
    confidence: "medium",
  },
  {
    module: "bio",
    sampleSize: 3,
    rawScore: 2,
    centerScore: 5.5,
    range: { low: 4.0, high: 7.5 },
    confidence: "low",
  },
  {
    module: "chem",
    sampleSize: 0,
    rawScore: null,
    centerScore: null,
    range: null,
    confidence: null,
  },
];

const SAMPLE_TASKS: DashboardTask[] = [
  {
    id: "demo-task-1",
    taskType: "practice_set",
    module: "m1",
    priorityWeight: 0.82,
    estimatedDurationMinutes: 15,
    blocked: false,
    jeeOverlapModal: "partial",
  },
  {
    id: "demo-task-2",
    taskType: "mock",
    module: "phys",
    priorityWeight: 0.75,
    estimatedDurationMinutes: 80,
    blocked: false,
    jeeOverlapModal: "none",
  },
  {
    id: "demo-task-3",
    taskType: "review",
    module: "bio",
    priorityWeight: 0.42,
    estimatedDurationMinutes: 10,
    blocked: true,
    jeeOverlapModal: "na",
  },
];

const SAMPLE_HISTORY: HistoryRow[] = [
  {
    id: "demo-h-1",
    context: "pacing_trainer",
    module: "m1",
    startedAt: new Date(Date.now() - 1000 * 60 * 60 * 2),
    completedAt: new Date(Date.now() - 1000 * 60 * 60 * 2 + 1000 * 60 * 12),
    sessionStatus: "submitted",
    rawScore: 8,
    totalTimeSeconds: 720,
    byClassification: {
      correct_fast: 6,
      correct_slow: 2,
      wrong_fast: 1,
      wrong_slow: 1,
    },
  },
  {
    id: "demo-h-2",
    context: "mock",
    module: "phys",
    startedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3),
    completedAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 3 + 1000 * 60 * 78),
    sessionStatus: "expired",
    rawScore: 14,
    totalTimeSeconds: 4680,
    byClassification: {
      correct_fast: 10,
      correct_slow: 4,
      wrong_fast: 5,
      wrong_slow: 3,
      wrong_strategic_abandon: 2,
      unanswered: 3,
    },
  },
];

const SAMPLE_INSIGHT: InsightCopy = {
  headlineKey: "fast_inaccurate",
  headline:
    "You moved fast but accuracy slipped — a few extra seconds on the harder items would likely change the answer.",
  takeaways: [
    "Average time was 38s vs target 55s.",
    "4 of 6 wrong answers were “Wrong, in time”.",
  ],
  suggestion: {
    label: "Try a 10-question practice set on algebra",
    href: "/practice/pacing/start?module=m1&topic_group=algebra",
  },
};

const SAMPLE_FOCUS: FocusTopic[] = [
  { topicId: "t1", name: "Statistics & probability", slug: "statistics", module: "m1" },
  { topicId: "t2", name: "Vectors", slug: "vectors", module: "m2" },
];

export default async function UiKitPage() {
  const cu = await requireUser();
  if (cu.user.role !== "admin") notFound();
  const isDev = process.env.NODE_ENV === "development";

  // Deadline 12 minutes from now → renders in warn tone.
  const demoDeadline = new Date(Date.now() + 12 * 60 * 1000).toISOString();

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="mb-10">
        <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
          Internal
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-text">UI kit</h1>
        <p className="mt-2 max-w-2xl text-sm text-text-muted">
          Design system primitives, classification taxonomy, the readiness range bar,
          and every composite component used across the product. Admin-gated.
        </p>
        {!isDev ? (
          <Alert className="mt-4 border-warning/40 bg-warning/5">
            <Info aria-hidden="true" />
            <AlertTitle>Non-development environment</AlertTitle>
            <AlertDescription>
              You are viewing this on <code>{process.env.NODE_ENV}</code>. Admin-only —
              public users hit 404.
            </AlertDescription>
          </Alert>
        ) : null}
      </header>

      <Section title="Typography" caption="Inter Variable, weight-driven hierarchy.">
        <Card className="gap-0">
          <CardContent className="space-y-3 px-6 py-6">
            <p className="text-4xl font-bold tracking-tight text-text">Display heading</p>
            <p className="text-3xl font-semibold text-text">Heading 1</p>
            <p className="text-2xl font-semibold text-text">Heading 2</p>
            <p className="text-lg font-semibold text-text">Heading 3</p>
            <p className="text-base text-text">Body — paragraph copy on results.</p>
            <p className="text-sm text-text-muted">Small / meta — captions and helper.</p>
            <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
              Eyebrow — section labels
            </p>
            <Separator className="my-4" />
            <p className="font-mono text-sm tabular-nums text-text">
              5.2–6.6 · 7.0 · 8.9 — tabular-nums
            </p>
          </CardContent>
        </Card>
      </Section>

      <Section title="Buttons">
        <Card className="gap-0">
          <CardContent className="flex flex-wrap items-center gap-3 px-6 py-6">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="link">Link</Button>
            <Button variant="destructive">Destructive</Button>
            <Button disabled>Disabled</Button>
            <Button size="sm">
              CTA <ArrowRight />
            </Button>
          </CardContent>
        </Card>
      </Section>

      <Section title="Cards">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Default card</CardTitle>
              <CardDescription>Header / content / footer slots</CardDescription>
              <CardAction>
                <Button variant="ghost" size="sm">
                  Edit
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-text-muted">
                Cards are the dominant container across the product.
              </p>
            </CardContent>
            <CardFooter className="justify-end">
              <Button size="sm">Action</Button>
            </CardFooter>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="size-4 text-brand-400" aria-hidden="true" />
                Card with icon
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-text-muted">
                Icons are minimal, line-based, consistent stroke (lucide-react).
              </p>
            </CardContent>
          </Card>
        </div>
      </Section>

      <Section title="Form primitives">
        <Card className="gap-0">
          <CardContent className="space-y-4 px-6 py-6">
            <div className="space-y-1.5">
              <Label htmlFor="kit-email">Email</Label>
              <Input id="kit-email" placeholder="you@example.com" type="email" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="kit-error">Email (invalid)</Label>
              <Input id="kit-error" defaultValue="not an email" aria-invalid="true" type="email" />
              <p className="text-xs text-error">Enter a valid email address.</p>
            </div>
          </CardContent>
        </Card>
      </Section>

      <Section title="Badges">
        <Card className="gap-0">
          <CardContent className="flex flex-wrap items-center gap-3 px-6 py-6">
            <Badge>Default</Badge>
            <Badge variant="secondary">Secondary</Badge>
            <Badge variant="outline">Outline</Badge>
            <Badge variant="destructive">Destructive</Badge>
          </CardContent>
        </Card>
      </Section>

      <Section title="Classification badges" caption="Friendly labels; enum values unchanged.">
        <Card className="gap-0">
          <CardContent className="flex flex-wrap gap-2 px-6 py-6">
            {OUTCOME_CLASSIFICATIONS.filter((c) => c !== "na").map((c) => (
              <ClassificationBadge key={c} classification={c} />
            ))}
          </CardContent>
        </Card>
      </Section>

      <Section title="Readiness range bar" caption="1.0–9.0 · target line · confidence intensity.">
        <Card className="gap-0">
          <CardContent className="grid gap-6 px-6 py-6 sm:grid-cols-2">
            <Labeled label="High confidence (n=22)">
              <ReadinessRangeBar module="m1" low={6.2} high={7.0} confidence="high" sampleSize={22} />
            </Labeled>
            <Labeled label="Medium confidence (n=11)">
              <ReadinessRangeBar module="phys" low={5.2} high={6.6} confidence="medium" sampleSize={11} />
            </Labeled>
            <Labeled label="Low confidence (hatched, n=3)">
              <ReadinessRangeBar module="bio" low={4.0} high={7.5} confidence="low" sampleSize={3} />
            </Labeled>
            <Labeled label="Empty (n=0)">
              <ReadinessRangeBar module="chem" low={null} high={null} confidence={null} sampleSize={0} />
            </Labeled>
          </CardContent>
        </Card>
      </Section>

      <Section title="ReadinessCard" caption="Dashboard + diagnostic results.">
        <div className="grid gap-3 sm:grid-cols-2">
          {SAMPLE_READINESS.map((r) => (
            <ReadinessCard key={r.module} result={r} />
          ))}
        </div>
      </Section>

      <Section title="TaskCard" caption="Dashboard 'Today' queue.">
        <div className="space-y-3">
          {SAMPLE_TASKS.map((t) => (
            <TaskCard key={t.id} task={t} showJeeBadge />
          ))}
        </div>
      </Section>

      <Section title="HistoryRowCard">
        <ol className="space-y-3">
          {SAMPLE_HISTORY.map((row) => (
            <li key={row.id}>
              <HistoryRowCard row={row} />
            </li>
          ))}
        </ol>
      </Section>

      <Section title="ResultsInsight" caption="Stage F.5 insight card — copy is content, untouched.">
        <ResultsInsight insight={SAMPLE_INSIGHT} />
      </Section>

      <Section title="DiagnosticBanner">
        <DiagnosticBanner
          sessionId="00000000-0000-0000-0000-000000000000"
          submittedAt={new Date(Date.now() - 1000 * 60 * 60 * 6)}
          result={{
            modules_assessed: ["m1", "phys", "bio"],
            per_module_estimated_range: {},
            per_module_confidence: {},
            weakest_module: "bio",
            strongest_module: "m1",
            recommended_focus_topics: ["statistics", "vectors", "mechanics"],
            pacing_summary: "comfortable",
          }}
        />
      </Section>

      <Section title="JeeFocusPanel">
        <JeeFocusPanel topics={SAMPLE_FOCUS} />
      </Section>

      <Section title="TimerPill" caption="Client component; tone shifts with remaining time.">
        <Card className="gap-0">
          <CardContent className="flex flex-wrap items-center gap-4 px-6 py-6">
            <TimerPill deadlineIso={demoDeadline} warnAtSeconds={600} />
            <span className="text-xs text-text-muted">
              ↑ 12 min remaining — warn tone (warnAtSeconds=600)
            </span>
          </CardContent>
        </Card>
      </Section>

      <Section title="ForcedAnswerDialog" caption="Spec §6.4 verbatim. Focus-trapped, ESC closes.">
        <Card className="gap-0">
          <CardContent className="px-6 py-6">
            <ForcedAnswerDemo />
          </CardContent>
        </Card>
      </Section>

      <Section title="States" caption="Empty / loading / error.">
        <div className="grid gap-4 md:grid-cols-3">
          <EmptyState
            icon={<BookOpen className="size-6" />}
            title="No completed sessions yet"
            body="Start with the diagnostic or a practice trainer set."
            action={<Button size="sm">Start diagnostic</Button>}
          />
          <LoadingState rows={2} />
          <ErrorState title="Could not load readiness" body="Try refreshing the page." />
        </div>
      </Section>

      <Section title="Alerts">
        <div className="space-y-3">
          <Alert>
            <Info aria-hidden="true" />
            <AlertTitle>Diagnostic ready</AlertTitle>
            <AlertDescription>
              Take the diagnostic to get an initial readiness range across your target modules.
            </AlertDescription>
          </Alert>
          <Alert variant="destructive">
            <AlertTitle>Submission failed</AlertTitle>
            <AlertDescription>Try again — your answers are preserved.</AlertDescription>
          </Alert>
        </div>
      </Section>

      <Section title="Skeleton">
        <Card className="gap-0">
          <CardContent className="space-y-3 px-6 py-6">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </CardContent>
        </Card>
      </Section>
    </main>
  );
}

function Section({
  title,
  caption,
  children,
}: {
  title: string;
  caption?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-10">
      <div className="mb-3">
        <h2 className="text-lg font-semibold text-text">{title}</h2>
        {caption ? <p className="mt-0.5 text-sm text-text-muted">{caption}</p> : null}
      </div>
      {children}
    </section>
  );
}

function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wide text-text-subtle">
        {label}
      </p>
      {children}
    </div>
  );
}

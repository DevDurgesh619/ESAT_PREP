import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { courseRequirements } from "@/db/schema/courses";
import { schools as schoolsTable } from "@/db/schema/schools";
import { readDraft } from "@/lib/onboarding/draft";
import { requireUser } from "@/lib/session";
import { reviewSchema } from "@/lib/onboarding/schemas";
import {
  computeTargetModules,
  TargetModulesValidationError,
} from "@/lib/target-modules";
import type { CourseRequirementsById } from "@/lib/target-modules";
import { ReviewSubmit } from "./ReviewSubmit";
import { eq, inArray } from "drizzle-orm";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { OnboardingStepper } from "../OnboardingStepper";
import { MODULE_LABELS } from "@/components/modules";
import type { Module } from "@/db/enums";

export default async function ReviewStepPage() {
  const cu = await requireUser();
  const draft = await readDraft(cu.user.id);
  const parsed = reviewSchema.safeParse(draft);
  if (!parsed.success) {
    redirect(draft.courses ? "/onboarding/context" : "/onboarding/courses");
  }
  const { courses, context } = parsed.data;

  const reqRows = await db
    .select()
    .from(courseRequirements)
    .where(inArray(courseRequirements.id, courses.target_course_ids));
  const requirementsById: CourseRequirementsById = {};
  for (const r of reqRows) requirementsById[r.id] = r;

  let targetModules: string[] = [];
  let computeError: string | null = null;
  try {
    targetModules = computeTargetModules(
      courses.target_course_ids,
      courses.selected_choice_modules,
      requirementsById,
    );
  } catch (e) {
    if (e instanceof TargetModulesValidationError) computeError = e.message;
    else throw e;
  }

  let schoolName: string | null = null;
  if (context.school_id) {
    const [row] = await db
      .select()
      .from(schoolsTable)
      .where(eq(schoolsTable.id, context.school_id));
    schoolName = row ? `${row.name} — ${row.city}, ${row.country}` : null;
  }

  return (
    <div>
      <OnboardingStepper currentStep={3} />

      <header className="relative mt-6 overflow-hidden rounded-xl border border-border bg-surface px-5 py-5 shadow-sm sm:px-6 sm:py-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-brand-500"
        />
        <p className="text-xs font-medium uppercase tracking-wide text-brand-300">
          Step 3 of 3
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Almost there — review your setup
        </h1>
        <p className="mt-1.5 text-sm text-text-muted">
          Have a quick look. You can jump back to any step if something looks off.
        </p>
      </header>

      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <ReviewCard title="Universities" editHref="/onboarding/courses">
          <p>{courses.target_universities.join(", ") || "—"}</p>
        </ReviewCard>
        <ReviewCard title="Courses" editHref="/onboarding/courses">
          <ul className="list-disc space-y-0.5 pl-5">
            {courses.target_course_ids.map((id) => {
              const req = requirementsById[id];
              return (
                <li key={id}>
                  {id}
                  {req ? ` — ${req.courseName}` : ""}
                </li>
              );
            })}
          </ul>
        </ReviewCard>
        <ReviewCard title="Choice modules" editHref="/onboarding/courses">
          {courses.selected_choice_modules.length === 0 ? (
            <p className="text-text-muted">No choice picks (all required-only courses).</p>
          ) : (
            <ul className="list-disc space-y-0.5 pl-5">
              {courses.selected_choice_modules.map((s) => (
                <li key={s.course_id}>
                  {s.course_id}:{" "}
                  {s.chosen_modules
                    .map((m) => MODULE_LABELS[m as Module] ?? m)
                    .join(", ")}
                </li>
              ))}
            </ul>
          )}
        </ReviewCard>
        <ReviewCard title="Target ESAT modules (computed)" editHref="/onboarding/courses">
          <p
            data-testid="review-target-modules"
            className={
              computeError ? "text-error" : "font-mono text-text"
            }
          >
            {computeError ? `error: ${computeError}` : targetModules.join(", ")}
          </p>
        </ReviewCard>
        <ReviewCard title="Sitting" editHref="/onboarding/context">
          <p>{context.target_sitting.replace("_", " ")}</p>
        </ReviewCard>
        <ReviewCard title="Current year" editHref="/onboarding/context">
          <p>{context.current_year.replace("_", " ")}</p>
        </ReviewCard>
        <ReviewCard title="Parallel curricula" editHref="/onboarding/context">
          <p>
            {context.parallel_curricula.length === 0
              ? "—"
              : context.parallel_curricula.join(", ")}
          </p>
        </ReviewCard>
        <ReviewCard title="JEE priority" editHref="/onboarding/context">
          <p>{context.jee_priority}</p>
        </ReviewCard>
        <ReviewCard title="Weekly hours" editHref="/onboarding/context">
          <p className="tabular-nums">{context.weekly_hours_available}</p>
        </ReviewCard>
        <ReviewCard title="Geography" editHref="/onboarding/context">
          <p>{context.geography}</p>
        </ReviewCard>
        <ReviewCard title="School" editHref="/onboarding/context">
          <p>{schoolName ?? "Not listed"}</p>
        </ReviewCard>
      </div>

      <div className="sticky bottom-0 -mx-4 mt-6 flex flex-col-reverse gap-2 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:border-0 sm:bg-transparent sm:p-0">
        <Button asChild variant="outline" size="lg" className="w-full sm:w-auto">
          <Link href="/onboarding/context">Back</Link>
        </Button>
        <ReviewSubmit disabled={Boolean(computeError)} />
      </div>
    </div>
  );
}

function ReviewCard({
  title,
  editHref,
  children,
}: {
  title: string;
  editHref: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="gap-0">
      <div className="px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-text-subtle">
            {title}
          </h2>
          <Link
            href={editHref as never}
            className="text-xs font-medium text-brand-400 hover:underline"
          >
            Edit
          </Link>
        </div>
        <div className="mt-1.5 text-sm text-text">{children}</div>
      </div>
    </Card>
  );
}

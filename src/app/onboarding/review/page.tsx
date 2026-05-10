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
      <h2 className="text-xl font-semibold">Step 3 of 3 — Review</h2>
      <p className="mt-1 text-sm text-gray-600">
        Confirm everything below. You can adjust each step before saving.
      </p>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card title="Universities" editHref="/onboarding/courses">
          <p>{courses.target_universities.join(", ") || "—"}</p>
        </Card>
        <Card title="Courses" editHref="/onboarding/courses">
          <ul className="list-disc pl-5">
            {courses.target_course_ids.map((id) => {
              const req = requirementsById[id];
              return (
                <li key={id}>
                  {id}{req ? ` — ${req.courseName}` : ""}
                </li>
              );
            })}
          </ul>
        </Card>
        <Card title="Choice modules" editHref="/onboarding/courses">
          {courses.selected_choice_modules.length === 0 ? (
            <p>No choice picks (all required-only courses).</p>
          ) : (
            <ul className="list-disc pl-5">
              {courses.selected_choice_modules.map((s) => (
                <li key={s.course_id}>
                  {s.course_id}: {s.chosen_modules.join(", ")}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Target ESAT modules (computed)" editHref="/onboarding/courses">
          <p data-testid="review-target-modules" className="font-mono">
            {computeError ? `error: ${computeError}` : targetModules.join(", ")}
          </p>
        </Card>
        <Card title="Sitting" editHref="/onboarding/context">
          <p>{context.target_sitting.replace("_", " ")}</p>
        </Card>
        <Card title="Current year" editHref="/onboarding/context">
          <p>{context.current_year.replace("_", " ")}</p>
        </Card>
        <Card title="Parallel curricula" editHref="/onboarding/context">
          <p>{context.parallel_curricula.length === 0 ? "—" : context.parallel_curricula.join(", ")}</p>
        </Card>
        <Card title="JEE priority" editHref="/onboarding/context">
          <p>{context.jee_priority}</p>
        </Card>
        <Card title="Weekly hours" editHref="/onboarding/context">
          <p>{context.weekly_hours_available}</p>
        </Card>
        <Card title="Geography" editHref="/onboarding/context">
          <p>{context.geography}</p>
        </Card>
        <Card title="School" editHref="/onboarding/context">
          <p>{schoolName ?? "Not listed"}</p>
        </Card>
      </div>

      <ReviewSubmit disabled={Boolean(computeError)} />
    </div>
  );
}

function Card({
  title, editHref, children,
}: {
  title: string;
  editHref: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded border border-gray-300 bg-white p-3 text-sm">
      <div className="flex items-center justify-between">
        <h4 className="font-medium">{title}</h4>
        <Link href={editHref as any} className="text-xs underline">Edit</Link>
      </div>
      <div className="mt-1 text-gray-700">{children}</div>
    </div>
  );
}

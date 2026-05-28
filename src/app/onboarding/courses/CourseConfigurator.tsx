"use client";
import { useActionState, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { computeTargetModules, TargetModulesValidationError } from "@/lib/target-modules";
import type { Module } from "@/db/enums";
import type { SelectedChoiceModule } from "@/db/schema/users";
import type { CoursesStepInput } from "@/lib/onboarding/schemas";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { OnboardingStepper } from "../OnboardingStepper";
import { submitCoursesStep, type CoursesActionState } from "./actions";

type University = "cambridge" | "imperial" | "ucl" | "oxford";

type CourseRow = {
  id: string;
  university: University;
  ucasCourseCode: string;
  courseName: string;
  requiredModules: Module[];
  choiceModuleSets: Module[][];
};

const initialState: CoursesActionState = { error: null };

const UNI_LABEL: Record<University, string> = {
  cambridge: "Cambridge",
  imperial: "Imperial",
  ucl: "UCL",
  oxford: "Oxford",
};

const MODULE_LABEL: Record<Module, string> = {
  m1: "Maths 1",
  m2: "Maths 2",
  bio: "Biology",
  chem: "Chemistry",
  phys: "Physics",
};

export function CourseConfigurator({
  initial,
}: {
  initial: CoursesStepInput | null;
}) {
  const [courses, setCourses] = useState<CourseRow[] | null>(null);
  const [universities, setUniversities] = useState<University[]>(
    initial?.target_universities ?? [],
  );
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>(
    initial?.target_course_ids ?? [],
  );
  const [picks, setPicks] = useState<Record<string, (Module | "")[]>>(() => {
    const out: Record<string, (Module | "")[]> = {};
    for (const s of initial?.selected_choice_modules ?? []) {
      out[s.course_id] = s.chosen_modules;
    }
    return out;
  });
  const [state, action, pending] = useActionState(submitCoursesStep, initialState);

  useEffect(() => {
    void fetch("/api/courses")
      .then((r) => r.json())
      .then((d: { courses: CourseRow[] }) => setCourses(d.courses));
  }, []);

  const coursesByUni = useMemo(() => {
    const out: Record<University, CourseRow[]> = {
      cambridge: [], imperial: [], ucl: [], oxford: [],
    };
    if (!courses) return out;
    for (const c of courses) out[c.university].push(c);
    return out;
  }, [courses]);

  const requirementsById = useMemo(() => {
    const out: Record<string, CourseRow> = {};
    for (const c of courses ?? []) out[c.id] = c;
    return out;
  }, [courses]);

  const visibleCourses = useMemo(() => {
    if (!courses) return [];
    return universities.flatMap((u) => coursesByUni[u]);
  }, [courses, universities, coursesByUni]);

  const selectedChoiceModules: SelectedChoiceModule[] = useMemo(() => {
    const out: SelectedChoiceModule[] = [];
    for (const id of selectedCourseIds) {
      const arr = picks[id];
      if (arr && arr.length > 0 && arr.every((p) => p !== "")) {
        out.push({ course_id: id, chosen_modules: arr as Module[] });
      }
    }
    return out;
  }, [picks, selectedCourseIds]);

  const targetModulesPreview = useMemo(() => {
    if (selectedCourseIds.length === 0) return [] as Module[];
    try {
      return computeTargetModules(
        selectedCourseIds,
        selectedChoiceModules,
        requirementsById as unknown as Parameters<typeof computeTargetModules>[2],
      );
    } catch (e) {
      if (e instanceof TargetModulesValidationError) return [];
      throw e;
    }
  }, [selectedCourseIds, selectedChoiceModules, requirementsById]);

  const isReady =
    selectedCourseIds.length > 0 &&
    selectedCourseIds.every((id) => {
      const r = requirementsById[id];
      if (!r) return false;
      if (r.choiceModuleSets.length === 0) return true;
      const arr = picks[id];
      return (
        arr &&
        arr.length === r.choiceModuleSets.length &&
        arr.every((p, i) => p !== "" && r.choiceModuleSets[i]!.includes(p as Module))
      );
    });

  const payload: CoursesStepInput = {
    target_universities: universities,
    target_course_ids: selectedCourseIds,
    selected_choice_modules: selectedChoiceModules,
  };

  return (
    <div>
      <OnboardingStepper currentStep={1} />

      <header className="relative mt-6 overflow-hidden rounded-xl border border-border bg-surface px-5 py-5 shadow-sm sm:px-6 sm:py-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-brand-500"
        />
        <p className="text-xs font-medium uppercase tracking-wide text-brand-300">
          Step 1 of 3
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text sm:text-3xl">
          Where are you applying?
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-text-muted">
          Pick your universities and the courses you're aiming for. We'll work out
          which ESAT modules you need from there.
        </p>
      </header>

      <section className="mt-6" aria-labelledby="uni-heading">
        <h2 id="uni-heading" className="text-sm font-semibold text-text">
          Universities
        </h2>
        <p className="mt-0.5 text-xs text-text-subtle">
          Tap any that apply.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(UNI_LABEL) as University[]).map((u) => {
            const checked = universities.includes(u);
            return (
              <label
                key={u}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${
                  checked
                    ? "border-brand-500 bg-brand-500 text-background shadow-sm"
                    : "border-border bg-surface text-text hover:border-brand-500/50 hover:bg-surface-muted"
                }`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={checked}
                  onChange={() => {
                    setUniversities((prev) =>
                      prev.includes(u) ? prev.filter((p) => p !== u) : [...prev, u],
                    );
                    if (checked) {
                      const stillSelected = selectedCourseIds.filter(
                        (id) => requirementsById[id]?.university !== u,
                      );
                      setSelectedCourseIds(stillSelected);
                    }
                  }}
                />
                {checked ? <Check className="size-4" aria-hidden="true" /> : null}
                {UNI_LABEL[u]}
              </label>
            );
          })}
        </div>
      </section>

      {universities.length === 0 ? (
        <Card className="mt-6 gap-0">
          <div className="px-4 py-6 text-center sm:px-6">
            <p className="text-sm font-medium text-text">No universities yet</p>
            <p className="mt-1 text-xs text-text-muted">
              Choose at least one university above to see its courses.
            </p>
          </div>
        </Card>
      ) : courses === null ? (
        <Card className="mt-6 gap-0">
          <div className="px-4 py-6 text-center sm:px-6">
            <p className="text-sm text-text-subtle">Loading courses…</p>
          </div>
        </Card>
      ) : (
        <section className="mt-6" aria-labelledby="course-heading">
          <h2 id="course-heading" className="text-sm font-semibold text-text">
            Courses
          </h2>
          <p className="mt-0.5 text-xs text-text-subtle">
            Pick every course you're applying to.
          </p>
          <ul className="mt-3 space-y-2">
            {visibleCourses.map((c) => {
              const checked = selectedCourseIds.includes(c.id);
              return (
                <li
                  key={c.id}
                  data-testid={`course-${c.id}`}
                  className={`rounded-xl border bg-surface transition-colors ${
                    checked
                      ? "border-brand-500/60 ring-1 ring-brand-500/20"
                      : "border-border hover:border-brand-500/40"
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-3 px-4 py-3.5 sm:px-5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSelectedCourseIds((prev) =>
                          prev.includes(c.id)
                            ? prev.filter((p) => p !== c.id)
                            : [...prev, c.id],
                        );
                      }}
                      className="mt-0.5 size-4 shrink-0 cursor-pointer accent-brand-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-text">
                          {UNI_LABEL[c.university]}
                        </span>
                        <span className="text-sm text-text">— {c.courseName}</span>
                      </div>
                      <p className="mt-0.5 font-mono text-xs text-text-subtle">
                        {c.id}
                      </p>
                      {c.requiredModules.length > 0 ? (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-text-subtle">Required:</span>
                          {c.requiredModules.map((m) => (
                            <Badge key={m} variant="secondary" className="font-normal">
                              {MODULE_LABEL[m]}
                            </Badge>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </label>

                  {checked && c.choiceModuleSets.length > 0 ? (
                    <div className="border-t border-border bg-surface-muted/40 px-4 py-3 sm:px-5">
                      <p className="text-xs font-medium uppercase tracking-wide text-text-subtle">
                        Choose your optional module
                        {c.choiceModuleSets.length > 1 ? "s" : ""}
                      </p>
                      <div className="mt-2 space-y-3">
                        {c.choiceModuleSets.map((allowed, i) => (
                          <ChoicePicker
                            key={i}
                            courseId={c.id}
                            setIndex={i}
                            allowed={allowed}
                            totalSets={c.choiceModuleSets.length}
                            picks={picks}
                            setPicks={setPicks}
                          />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section
        className="mt-8 rounded-xl border border-border bg-surface p-4 sm:p-5"
        aria-labelledby="modules-heading"
        data-testid="target-modules"
      >
        <div className="flex items-baseline justify-between gap-2">
          <h2 id="modules-heading" className="text-sm font-semibold text-text">
            Your ESAT modules
          </h2>
          {targetModulesPreview.length > 0 ? (
            <span className="text-xs text-text-subtle">
              {targetModulesPreview.length} module
              {targetModulesPreview.length === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>
        {targetModulesPreview.length === 0 ? (
          <p className="mt-2 text-sm text-text-muted">
            Pick at least one course to see which modules you need.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {targetModulesPreview.map((m) => (
              <Badge key={m} variant="default">
                {MODULE_LABEL[m]}
              </Badge>
            ))}
          </div>
        )}
      </section>

      <form action={action} className="mt-6">
        <input type="hidden" name="payload" value={JSON.stringify(payload)} />
        {state.error ? (
          <p
            data-testid="form-error"
            className="mb-3 rounded-md border border-error/40 bg-error/10 px-3 py-2 text-sm text-error"
          >
            {state.error}
          </p>
        ) : null}
        <div className="sticky bottom-0 -mx-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0">
          <Button
            type="submit"
            disabled={!isReady || pending}
            size="lg"
            className="w-full sm:w-auto"
          >
            {pending ? "Saving…" : "Continue"}
            {!pending ? <ArrowRight /> : null}
          </Button>
        </div>
      </form>
    </div>
  );
}

function ChoicePicker({
  courseId, setIndex, allowed, totalSets, picks, setPicks,
}: {
  courseId: string;
  setIndex: number;
  allowed: Module[];
  totalSets: number;
  picks: Record<string, (Module | "")[]>;
  setPicks: (next: Record<string, (Module | "")[]>) => void;
}) {
  const current = picks[courseId]?.[setIndex] ?? "";
  const label =
    totalSets > 1 ? `Choice ${setIndex + 1}` : "Module";
  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
      <span className="text-xs font-medium text-text-subtle sm:w-20">
        {label}
      </span>
      <select
        data-testid={`pick-${courseId}-${setIndex}`}
        value={current}
        onChange={(e) => {
          const next = { ...picks };
          const arr = [...(next[courseId] ?? [])];
          while (arr.length <= setIndex) arr.push("");
          arr[setIndex] = e.target.value as Module | "";
          next[courseId] = arr;
          setPicks(next);
        }}
        className="block w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text shadow-xs focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:flex-1"
      >
        <option value="">— Select —</option>
        {allowed.map((m) => (
          <option key={m} value={m}>
            {MODULE_LABEL[m]}
          </option>
        ))}
      </select>
    </div>
  );
}

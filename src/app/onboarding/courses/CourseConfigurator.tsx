"use client";
import { useActionState, useEffect, useMemo, useState } from "react";
import { computeTargetModules, TargetModulesValidationError } from "@/lib/target-modules";
import type { Module } from "@/db/enums";
import type { SelectedChoiceModule } from "@/db/schema/users";
import type { CoursesStepInput } from "@/lib/onboarding/schemas";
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
  // Map of course_id → array of picked module per choice set.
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
        // Cast: requirementsById has the right shape via duck typing for our pure fn.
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
      <h2 className="text-xl font-semibold">Step 1 of 3 — Target courses</h2>
      <p className="mt-1 text-sm text-gray-600">
        Select the universities and courses you're applying to. We'll compute the
        ESAT modules you need to prepare for.
      </p>

      <section className="mt-6">
        <h3 className="text-sm font-medium">Universities</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(UNI_LABEL) as University[]).map((u) => {
            const checked = universities.includes(u);
            return (
              <label
                key={u}
                className={`cursor-pointer rounded border px-3 py-1 text-sm ${
                  checked ? "border-black bg-black text-white" : "border-gray-300 bg-white"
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
                      // Deselect courses for this uni.
                      const stillSelected = selectedCourseIds.filter(
                        (id) => requirementsById[id]?.university !== u,
                      );
                      setSelectedCourseIds(stillSelected);
                    }
                  }}
                />
                {UNI_LABEL[u]}
              </label>
            );
          })}
        </div>
      </section>

      {courses === null && (
        <p className="mt-6 text-sm text-gray-500">Loading courses…</p>
      )}

      {courses !== null && universities.length > 0 && (
        <section className="mt-6">
          <h3 className="text-sm font-medium">Courses</h3>
          <ul className="mt-2 space-y-2">
            {visibleCourses.map((c) => {
              const checked = selectedCourseIds.includes(c.id);
              return (
                <li key={c.id} className="rounded border border-gray-300 bg-white p-3" data-testid={`course-${c.id}`}>
                  <label className="flex items-start gap-2 text-sm">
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
                    />
                    <span>
                      <strong>{UNI_LABEL[c.university]}</strong> — {c.courseName}
                      {" "}<span className="text-gray-500">({c.id})</span>
                    </span>
                  </label>

                  {checked && (
                    <div className="mt-2 ml-6 text-xs text-gray-700">
                      <div>
                        Required: {c.requiredModules.length === 0
                          ? "—"
                          : c.requiredModules.map((m) => MODULE_LABEL[m]).join(", ")}
                      </div>
                      {c.choiceModuleSets.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {c.choiceModuleSets.map((allowed, i) => (
                            <ChoicePicker
                              key={i}
                              courseId={c.id}
                              setIndex={i}
                              allowed={allowed}
                              picks={picks}
                              setPicks={setPicks}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-8 rounded border border-gray-300 bg-white p-3" data-testid="target-modules">
        <h3 className="text-sm font-medium">Your ESAT modules</h3>
        <p className="mt-1 text-sm">
          {targetModulesPreview.length === 0
            ? "Select at least one course to see your required modules."
            : targetModulesPreview.map((m) => MODULE_LABEL[m]).join(", ")}
        </p>
      </section>

      <form action={action} className="mt-6">
        <input type="hidden" name="payload" value={JSON.stringify(payload)} />
        {state.error && (
          <p data-testid="form-error" className="text-sm text-red-600">{state.error}</p>
        )}
        <button
          type="submit"
          disabled={!isReady || pending}
          className="mt-2 rounded bg-black px-4 py-2 text-white disabled:opacity-50"
        >
          {pending ? "Saving…" : "Continue"}
        </button>
      </form>
    </div>
  );
}

function ChoicePicker({
  courseId, setIndex, allowed, picks, setPicks,
}: {
  courseId: string;
  setIndex: number;
  allowed: Module[];
  picks: Record<string, (Module | "")[]>;
  setPicks: (next: Record<string, (Module | "")[]>) => void;
}) {
  const current = picks[courseId]?.[setIndex] ?? "";
  return (
    <div>
      <span className="text-xs text-gray-500">Choice {setIndex + 1}:</span>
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
        className="ml-2 rounded border border-gray-300 px-2 py-1"
      >
        <option value="">—</option>
        {allowed.map((m) => (
          <option key={m} value={m}>
            {MODULE_LABEL[m]}
          </option>
        ))}
      </select>
    </div>
  );
}

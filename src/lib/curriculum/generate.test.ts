// Pure-decision tests for `decideTasks`. The DB-touching `generateTasksForUser`
// is covered by the Playwright suite — here we exhaustively walk the rule
// branches without spinning up Postgres.
import { describe, it, expect } from "vitest";
import { decideTasks, type DecideInput } from "./generate";
import { taskKeyForPracticeSet, taskKeyForReview } from "./task-key";

const FIXED_NOW = new Date("2026-05-11T12:00:00Z");

function baseInput(overrides: Partial<DecideInput> = {}): DecideInput {
  return {
    profile: {
      targetModules: ["m1", "m2", "phys"],
      parallelCurricula: [],
      jeePriority: "na",
      weeklyHoursAvailable: 10,
    },
    readiness: [
      { module: "m1", sampleSize: 0, rawScore: null, centerScore: null, range: null, confidence: null },
      { module: "m2", sampleSize: 0, rawScore: null, centerScore: null, range: null, confidence: null },
      { module: "phys", sampleSize: 0, rawScore: null, centerScore: null, range: null, confidence: null },
    ],
    hasAnyAction: false,
    hasAnyDiagnostic: false,
    recentWrongSlowsByTopic: new Map(),
    activeDailyStreak: 0,
    modalJeeOverlapByModule: { m1: "na", m2: "na", phys: "na" },
    modalJeeOverlapByTopic: new Map(),
    existingTaskKeys: new Set(),
    recentPracticeIdsByModule: new Map(),
    now: new Date("2026-05-11T12:00:00Z"),
    ...overrides,
  };
}

describe("decideTasks — bootstrap", () => {
  it("brand-new student gets a diagnostic task + per-module practice + per-module mocks", () => {
    const tasks = decideTasks(baseInput());
    const byType = tasks.reduce<Record<string, number>>((acc, t) => {
      acc[t.taskType] = (acc[t.taskType] ?? 0) + 1;
      return acc;
    }, {});
    expect(byType.diagnostic).toBe(1);
    expect(byType.practice_set).toBe(3);
    expect(byType.mock).toBe(3);
  });

  it("no diagnostic task if user already has a diagnostic submission", () => {
    const tasks = decideTasks(baseInput({ hasAnyDiagnostic: true }));
    expect(tasks.filter((t) => t.taskType === "diagnostic")).toHaveLength(0);
  });

  it("no diagnostic task if user has any prior action", () => {
    const tasks = decideTasks(baseInput({ hasAnyAction: true }));
    expect(tasks.filter((t) => t.taskType === "diagnostic")).toHaveLength(0);
  });
});

describe("decideTasks — practice sets", () => {
  it("priority weight is inverse to readiness (weak module = high priority)", () => {
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        readiness: [
          { module: "m1", sampleSize: 30, rawScore: 0.9, centerScore: 7.5, range: { low: 7.1, high: 7.9 }, confidence: "medium" },
          { module: "m2", sampleSize: 30, rawScore: 0.2, centerScore: 2.4, range: { low: 2.0, high: 2.8 }, confidence: "medium" },
          { module: "phys", sampleSize: 0, rawScore: null, centerScore: null, range: null, confidence: null },
        ],
      }),
    );
    const m1 = tasks.find((t) => t.taskType === "practice_set" && t.module === "m1")!;
    const m2 = tasks.find((t) => t.taskType === "practice_set" && t.module === "m2")!;
    const phys = tasks.find((t) => t.taskType === "practice_set" && t.module === "phys")!;
    // m2 (weakest) > m1 (strong) for practice priority.
    expect(m2.priorityWeight).toBeGreaterThan(m1.priorityWeight);
    // phys (unknown) gets the unknown-default high priority.
    expect(phys.priorityWeight).toBe(0.8);
  });

  it("skips practice_set generation when the same week's key already exists", () => {
    const sameWeekKey = taskKeyForPracticeSet("m1", FIXED_NOW);
    const tasks = decideTasks(
      baseInput({
        existingTaskKeys: new Set([sameWeekKey]),
        hasAnyAction: true,
        hasAnyDiagnostic: true,
      }),
    );
    expect(tasks.find((t) => t.taskType === "practice_set" && t.module === "m1")).toBeUndefined();
    // m2 and phys still generate.
    expect(tasks.filter((t) => t.taskType === "practice_set")).toHaveLength(2);
  });
});

describe("decideTasks — mocks gated on practice", () => {
  it("mock task is created with prerequisiteTaskIds from recent practice sets", () => {
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        recentPracticeIdsByModule: new Map([
          ["m1" as const, ["pp-1", "pp-2", "pp-old"]],
        ]),
      }),
    );
    const mock = tasks.find((t) => t.taskType === "mock" && t.module === "m1")!;
    expect(mock.prerequisiteTaskIds).toEqual(["pp-1", "pp-2"]);
  });

  it("mock priority scales with readiness (fluent students mock more)", () => {
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        readiness: [
          { module: "m1", sampleSize: 30, rawScore: 0.9, centerScore: 8.0, range: { low: 7.6, high: 8.4 }, confidence: "medium" },
          { module: "m2", sampleSize: 30, rawScore: 0.2, centerScore: 2.0, range: { low: 1.6, high: 2.4 }, confidence: "medium" },
          { module: "phys", sampleSize: 0, rawScore: null, centerScore: null, range: null, confidence: null },
        ],
      }),
    );
    const m1 = tasks.find((t) => t.taskType === "mock" && t.module === "m1")!;
    const m2 = tasks.find((t) => t.taskType === "mock" && t.module === "m2")!;
    expect(m1.priorityWeight).toBeGreaterThan(m2.priorityWeight);
  });
});

describe("decideTasks — review injection", () => {
  it("generates a review task per topic with ≥1 wrong_slow/wrong_strategic_abandon in last 7d", () => {
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        recentWrongSlowsByTopic: new Map([
          ["topic-alg", { topicId: "topic-alg", count: 1 }],
          ["topic-calc", { topicId: "topic-calc", count: 3 }],
        ]),
        modalJeeOverlapByTopic: new Map([
          ["topic-alg", "na"],
          ["topic-calc", "na"],
        ]),
      }),
    );
    const reviews = tasks.filter((t) => t.taskType === "review");
    expect(reviews).toHaveLength(2);
    for (const r of reviews) expect(r.priorityWeight).toBeCloseTo(0.6, 5);
  });

  it("skips review when same-week task_key already exists", () => {
    const existingKey = taskKeyForReview("topic-alg", FIXED_NOW);
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        recentWrongSlowsByTopic: new Map([
          ["topic-alg", { topicId: "topic-alg", count: 1 }],
        ]),
        modalJeeOverlapByTopic: new Map([["topic-alg", "na"]]),
        existingTaskKeys: new Set([existingKey]),
      }),
    );
    expect(tasks.filter((t) => t.taskType === "review")).toHaveLength(0);
  });
});

describe("decideTasks — rest task (14-day streak)", () => {
  it("does NOT generate a rest task at 5 days (user-revised threshold)", () => {
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        activeDailyStreak: 5,
      }),
    );
    expect(tasks.find((t) => t.taskType === "rest")).toBeUndefined();
  });

  it("does NOT generate a rest task at 13 days", () => {
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        activeDailyStreak: 13,
      }),
    );
    expect(tasks.find((t) => t.taskType === "rest")).toBeUndefined();
  });

  it("generates a rest task at 14 days", () => {
    const tasks = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        activeDailyStreak: 14,
      }),
    );
    const rest = tasks.find((t) => t.taskType === "rest");
    expect(rest).toBeDefined();
    expect(rest!.priorityWeight).toBe(0.9);
    expect(rest!.estimatedDurationMinutes).toBe(0);
  });
});

describe("decideTasks — JEE modulation", () => {
  it("gate open + module modal jee_overlap='none' → practice weight boosted", () => {
    const noJee = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        readiness: [
          { module: "m1", sampleSize: 30, rawScore: 0.5, centerScore: 4.5, range: { low: 4.1, high: 4.9 }, confidence: "medium" },
          { module: "m2", sampleSize: 30, rawScore: 0.5, centerScore: 4.5, range: { low: 4.1, high: 4.9 }, confidence: "medium" },
          { module: "phys", sampleSize: 30, rawScore: 0.5, centerScore: 4.5, range: { low: 4.1, high: 4.9 }, confidence: "medium" },
        ],
        modalJeeOverlapByModule: { m1: "none", m2: "full", phys: "partial" },
      }),
    );
    const withJee = decideTasks(
      baseInput({
        hasAnyAction: true,
        hasAnyDiagnostic: true,
        profile: {
          targetModules: ["m1", "m2", "phys"],
          parallelCurricula: ["jee_main"],
          jeePriority: "balanced",
          weeklyHoursAvailable: 5,
        },
        readiness: [
          { module: "m1", sampleSize: 30, rawScore: 0.5, centerScore: 4.5, range: { low: 4.1, high: 4.9 }, confidence: "medium" },
          { module: "m2", sampleSize: 30, rawScore: 0.5, centerScore: 4.5, range: { low: 4.1, high: 4.9 }, confidence: "medium" },
          { module: "phys", sampleSize: 30, rawScore: 0.5, centerScore: 4.5, range: { low: 4.1, high: 4.9 }, confidence: "medium" },
        ],
        modalJeeOverlapByModule: { m1: "none", m2: "full", phys: "partial" },
      }),
    );
    const m1noJee = noJee.find((t) => t.taskType === "practice_set" && t.module === "m1")!;
    const m1withJee = withJee.find((t) => t.taskType === "practice_set" && t.module === "m1")!;
    const m2noJee = noJee.find((t) => t.taskType === "practice_set" && t.module === "m2")!;
    const m2withJee = withJee.find((t) => t.taskType === "practice_set" && t.module === "m2")!;
    // m1 (overlap='none') boosted under JEE gate.
    expect(m1withJee.priorityWeight).toBeGreaterThan(m1noJee.priorityWeight);
    // m2 (overlap='full') deprioritized under JEE gate.
    expect(m2withJee.priorityWeight).toBeLessThan(m2noJee.priorityWeight);
  });
});

describe("decideTasks — idempotency", () => {
  it("re-running with all task_keys present generates zero tasks", () => {
    const first = decideTasks(baseInput());
    const keys = new Set(first.map((t) => t.taskKey));
    const second = decideTasks(baseInput({ existingTaskKeys: keys }));
    expect(second).toHaveLength(0);
  });
});

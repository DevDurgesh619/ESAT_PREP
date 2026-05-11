import { describe, it, expect } from "vitest";
import {
  weekOfBucket,
  dayBucket,
  taskKeyForPracticeSet,
  taskKeyForMock,
  taskKeyForReview,
  taskKeyForRest,
  taskKeyForDiagnostic,
} from "./task-key";

describe("weekOfBucket", () => {
  it("returns 'weekof:YYYY-WW' format", () => {
    const r = weekOfBucket(new Date("2026-05-11T12:00:00Z"));
    expect(r).toMatch(/^weekof:\d{4}-\d{2}$/);
  });
  it("two dates in the same ISO week share a bucket", () => {
    const mon = new Date("2026-05-11T00:00:00Z"); // Monday
    const sun = new Date("2026-05-17T23:59:59Z"); // Sunday of same week
    expect(weekOfBucket(mon)).toBe(weekOfBucket(sun));
  });
  it("dates in different ISO weeks have different buckets", () => {
    const w1 = new Date("2026-05-11T00:00:00Z");
    const w2 = new Date("2026-05-18T00:00:00Z");
    expect(weekOfBucket(w1)).not.toBe(weekOfBucket(w2));
  });
});

describe("dayBucket", () => {
  it("returns 'day:YYYY-MM-DD' format", () => {
    expect(dayBucket(new Date("2026-05-11T12:00:00Z"))).toBe("day:2026-05-11");
  });
});

describe("taskKey* generators", () => {
  it("practice_set includes module + week", () => {
    const k = taskKeyForPracticeSet("m1", new Date("2026-05-11T00:00:00Z"));
    expect(k).toMatch(/^practice_set:m1:weekof:\d{4}-\d{2}$/);
  });
  it("mock is module-stable across runs", () => {
    expect(taskKeyForMock("m2")).toBe("mock:m2:after_practice");
  });
  it("review includes topic + week", () => {
    const k = taskKeyForReview("topic-uuid", new Date("2026-05-11T00:00:00Z"));
    expect(k).toMatch(/^review:topic-uuid:weekof:\d{4}-\d{2}$/);
  });
  it("rest is day-bucketed", () => {
    expect(taskKeyForRest(new Date("2026-05-11T00:00:00Z"))).toBe("rest:day:2026-05-11");
  });
  it("diagnostic is global per user", () => {
    expect(taskKeyForDiagnostic()).toBe("diagnostic:once");
  });
});

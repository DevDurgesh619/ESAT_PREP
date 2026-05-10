import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  DEFAULT_HARD_STOP_GRACE_SECONDS,
  getHardStopGraceSeconds,
  resolveTargetSeconds,
} from "./target-seconds";

describe("resolveTargetSeconds", () => {
  it("returns the version's target seconds (canonical at read time)", () => {
    expect(resolveTargetSeconds({ targetSeconds: 89 })).toBe(89);
    expect(resolveTargetSeconds({ targetSeconds: 9 })).toBe(9);
  });
});

describe("getHardStopGraceSeconds", () => {
  // Cast process.env so we can mutate NODE_ENV in tests (it's typed readonly).
  const env = process.env as unknown as Record<string, string | undefined>;
  let savedEnv: string | undefined;
  let savedNodeEnv: string | undefined;

  beforeEach(() => {
    savedEnv = env.PACING_HARD_STOP_GRACE_SECONDS;
    savedNodeEnv = env.NODE_ENV;
    delete env.PACING_HARD_STOP_GRACE_SECONDS;
    env.NODE_ENV = "development";
  });

  afterEach(() => {
    if (savedEnv === undefined) delete env.PACING_HARD_STOP_GRACE_SECONDS;
    else env.PACING_HARD_STOP_GRACE_SECONDS = savedEnv;
    if (savedNodeEnv === undefined) delete env.NODE_ENV;
    else env.NODE_ENV = savedNodeEnv;
  });

  it("returns the spec default when no env var", () => {
    expect(getHardStopGraceSeconds()).toBe(DEFAULT_HARD_STOP_GRACE_SECONDS);
    expect(DEFAULT_HARD_STOP_GRACE_SECONDS).toBe(30);
  });

  it("respects the override in non-production", () => {
    env.PACING_HARD_STOP_GRACE_SECONDS = "2";
    expect(getHardStopGraceSeconds()).toBe(2);
  });

  it("ignores the override in production (returns default)", () => {
    env.PACING_HARD_STOP_GRACE_SECONDS = "2";
    env.NODE_ENV = "production";
    expect(getHardStopGraceSeconds()).toBe(DEFAULT_HARD_STOP_GRACE_SECONDS);
  });

  it("falls back to default for malformed values", () => {
    env.PACING_HARD_STOP_GRACE_SECONDS = "abc";
    expect(getHardStopGraceSeconds()).toBe(DEFAULT_HARD_STOP_GRACE_SECONDS);
    env.PACING_HARD_STOP_GRACE_SECONDS = "-5";
    expect(getHardStopGraceSeconds()).toBe(DEFAULT_HARD_STOP_GRACE_SECONDS);
  });
});

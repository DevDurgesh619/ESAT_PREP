import { describe, it, expect } from "vitest";
import { hashToken } from "./auth-tokens";

// Note: the DB-backed issueToken/consumeToken paths are exercised via the
// Playwright E2E suite (signup → verify, forgot-password → reset). This unit
// test covers the pure helper.
describe("hashToken", () => {
  it("is deterministic", () => {
    expect(hashToken("abc")).toBe(hashToken("abc"));
  });
  it("produces a 64-char hex sha256", () => {
    expect(hashToken("anything")).toMatch(/^[0-9a-f]{64}$/);
  });
  it("differs for different inputs", () => {
    expect(hashToken("a")).not.toBe(hashToken("b"));
  });
});

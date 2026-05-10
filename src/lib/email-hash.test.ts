import { describe, it, expect } from "vitest";
import { hashEmail, normalizeEmail } from "./email-hash";

describe("email-hash", () => {
  it("normalizes case and whitespace", () => {
    expect(normalizeEmail("  Foo@Bar.com ")).toBe("foo@bar.com");
  });

  it("produces the same hash for equivalent emails", () => {
    expect(hashEmail("Foo@Bar.com")).toBe(hashEmail("foo@bar.com"));
    expect(hashEmail("  foo@bar.com  ")).toBe(hashEmail("foo@bar.com"));
  });

  it("produces different hashes for different emails", () => {
    expect(hashEmail("a@b.com")).not.toBe(hashEmail("c@d.com"));
  });

  it("returns a 64-char hex sha256", () => {
    expect(hashEmail("foo@bar.com")).toMatch(/^[0-9a-f]{64}$/);
  });
});

import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword, MIN_PASSWORD_LENGTH } from "./password";

describe("password hashing", () => {
  it("hashes and verifies a strong password", async () => {
    const plaintext = "correct horse battery staple";
    const h = await hashPassword(plaintext);
    expect(h).not.toBe(plaintext);
    expect(await verifyPassword(plaintext, h)).toBe(true);
  });

  it("rejects wrong passwords", async () => {
    const h = await hashPassword("twelvechars1!");
    expect(await verifyPassword("wrongpassword!!", h)).toBe(false);
  });

  it("produces different hashes for the same plaintext (random salt)", async () => {
    const a = await hashPassword("anothergoodpwd!1");
    const b = await hashPassword("anothergoodpwd!1");
    expect(a).not.toBe(b);
  });

  it("rejects too-short passwords", async () => {
    await expect(hashPassword("short")).rejects.toThrow();
    expect(MIN_PASSWORD_LENGTH).toBeGreaterThanOrEqual(12);
  });

  it("verifyPassword returns false for malformed hash without throwing", async () => {
    expect(await verifyPassword("anything", "not-an-argon2-hash")).toBe(false);
  });
});

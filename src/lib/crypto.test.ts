import { describe, it, expect, beforeAll } from "vitest";
import { randomBytes } from "node:crypto";
import { encryptEmail, decryptEmail } from "./crypto";

describe("crypto (AES-256-GCM email encryption)", () => {
  beforeAll(() => {
    process.env.EMAIL_ENC_KEY = randomBytes(32).toString("base64");
  });

  it("round-trips a plaintext email", () => {
    const plain = "student@example.com";
    const ct = encryptEmail(plain);
    expect(ct).not.toContain(plain);
    expect(decryptEmail(ct)).toBe(plain);
  });

  it("produces different ciphertexts for the same plaintext (random IV)", () => {
    const a = encryptEmail("foo@bar.com");
    const b = encryptEmail("foo@bar.com");
    expect(a).not.toBe(b);
    expect(decryptEmail(a)).toBe(decryptEmail(b));
  });

  it("rejects tampered ciphertext", () => {
    const ct = encryptEmail("foo@bar.com");
    const buf = Buffer.from(ct, "base64");
    // Flip a byte in the ciphertext region (after iv+tag = 28 bytes)
    buf[buf.length - 1] = buf[buf.length - 1]! ^ 0xff;
    expect(() => decryptEmail(buf.toString("base64"))).toThrow();
  });

  it("rejects a wrong-length key", () => {
    const original = process.env.EMAIL_ENC_KEY;
    process.env.EMAIL_ENC_KEY = Buffer.from("short").toString("base64");
    try {
      expect(() => encryptEmail("x@y.z")).toThrow(/32 bytes/);
    } finally {
      process.env.EMAIL_ENC_KEY = original;
    }
  });
});

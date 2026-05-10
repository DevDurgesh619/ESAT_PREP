// AES-256-GCM email encryption.
// Prototype: key from EMAIL_ENC_KEY env var (base64, 32 bytes).
// Pre-launch gate: swap the key source for KMS — only this file changes.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12; // GCM standard
const KEY_BYTES = 32;

function getKey(): Buffer {
  const raw = process.env.EMAIL_ENC_KEY;
  if (!raw) {
    throw new Error(
      "EMAIL_ENC_KEY is not set. Generate with: openssl rand -base64 32",
    );
  }
  const key = Buffer.from(raw, "base64");
  if (key.length !== KEY_BYTES) {
    throw new Error(
      `EMAIL_ENC_KEY must decode to ${KEY_BYTES} bytes (got ${key.length}); use base64 of 32 random bytes.`,
    );
  }
  return key;
}

// Returns base64 of: iv (12) | authTag (16) | ciphertext.
export function encryptEmail(plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, getKey(), iv);
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, ct]).toString("base64");
}

export function decryptEmail(b64: string): string {
  const buf = Buffer.from(b64, "base64");
  if (buf.length < IV_BYTES + 16 + 1) {
    throw new Error("Ciphertext too short");
  }
  const iv = buf.subarray(0, IV_BYTES);
  const tag = buf.subarray(IV_BYTES, IV_BYTES + 16);
  const ct = buf.subarray(IV_BYTES + 16);
  const decipher = createDecipheriv(ALGO, getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
}

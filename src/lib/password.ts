// argon2id password hashing. @node-rs/argon2 defaults to argon2id with the
// OWASP 2026 baseline parameters (memory-hard, GPU-resistant, short verification).
// We pin the algorithm explicitly via numeric value (Algorithm.Argon2id = 2)
// because TypeScript's isolatedModules can't import const enums.
import { hash, verify } from "@node-rs/argon2";

const ARGON2_OPTS = { algorithm: 2 } as const; // 2 = Argon2id

export const MIN_PASSWORD_LENGTH = 12;

export async function hashPassword(plaintext: string): Promise<string> {
  if (plaintext.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  return hash(plaintext, ARGON2_OPTS);
}

export async function verifyPassword(plaintext: string, hashed: string): Promise<boolean> {
  try {
    return await verify(hashed, plaintext);
  } catch {
    // Malformed hash, library error, etc. — treat as non-match.
    return false;
  }
}

// Stable lookup key for User.email_hash and DiagnosticSubmission.email_hash.
// Spec §2.1: hash for lookup/dedupe; encrypted for sends.
import { createHash } from "node:crypto";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hashEmail(email: string): string {
  return createHash("sha256").update(normalizeEmail(email)).digest("hex");
}

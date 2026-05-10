// Composite course IDs — spec §4.1.
// Format: "<university>:<ucas_course_code>", all lowercase.
// e.g. "imperial:H600", "ucl:H600", "cambridge:H100", "oxford:H100".

import { UNIVERSITIES } from "@/db/enums";

type University = (typeof UNIVERSITIES)[number];

export type ParsedCourseId = {
  university: University;
  ucasCourseCode: string;
};

const VALID_UNI = new Set<string>(UNIVERSITIES);
// UCAS course codes are letter-then-digits (e.g. H600, H100, H810, BCF0).
// Allow A–Z and 0–9, length 4–5, at least one letter.
const UCAS_CODE_RE = /^[A-Z0-9]{4,5}$/;

export function formatCourseId(university: University, ucasCourseCode: string): string {
  const code = ucasCourseCode.toUpperCase();
  if (!UCAS_CODE_RE.test(code)) {
    throw new Error(`Invalid UCAS course code: ${ucasCourseCode}`);
  }
  return `${university.toLowerCase()}:${code}`;
}

export function parseCourseId(id: string): ParsedCourseId {
  const colon = id.indexOf(":");
  if (colon === -1) {
    throw new Error(`Malformed course ID (missing ':'): ${id}`);
  }
  const uni = id.slice(0, colon);
  const code = id.slice(colon + 1);
  if (!VALID_UNI.has(uni)) {
    throw new Error(`Unknown university in course ID: ${uni}`);
  }
  if (!UCAS_CODE_RE.test(code)) {
    throw new Error(`Invalid UCAS code in course ID: ${code}`);
  }
  return { university: uni as University, ucasCourseCode: code };
}

export function isCourseId(id: string): boolean {
  try {
    parseCourseId(id);
    return true;
  } catch {
    return false;
  }
}

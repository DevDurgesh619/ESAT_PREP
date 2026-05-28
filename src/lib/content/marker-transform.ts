// Stage H — pure transform: rewrite inline `[DIAGRAM …]` / `[IMAGE …]` /
// `[OPTIONS_TABLE …]` markers in a CSV row's question_body and per-option
// text into markdown images that reference the content-image API route.
//
// Convention (verified against the per-paper `_audit.md` Section 6 tables):
//   - Body marker `[DIAGRAM: <desc>]` or `[IMAGE: <desc>]` → an image.
//     * If exactly ONE marker in the body, file = `q<NN>.png`.
//     * If MORE than one (e.g. multi-diagram physics question), the i-th
//       marker (in source order, 0-indexed) maps to `q<NN><letter>.png`
//       where letter = 'a' + i. The marker's own `A`/`B` label is informational.
//   - Option text equal to a bare `[IMAGE]` (with or without a description)
//     means the option IS a diagram, file = `q<NN>_opt<LETTER>.png` where
//     LETTER = 'A' + option_index.
//   - Body marker `[OPTIONS_TABLE: <desc>]` → a single composite image
//     containing every answer choice (e.g. a multi-column table the student
//     must read). The marker is stripped from the rendered body; the image
//     is exposed separately via `optionsTableImagePath` and rendered above
//     the lettered option buttons. File-lookup priority (see resolveTable):
//       1. `q<NN>_options.png`      — the canonical name (lowercase plural).
//       2. `q<NN>_OptionTable.png`  — legacy Stage H name; still accepted.
//       3. `q<NN>_optA.png`         — legacy NSAA convention when no _optB
//                                     sibling exists (one-file = whole table).
//       4. `q<NN>b.png`             — legacy ENGAA convention; only valid
//                                     when the body has exactly one body
//                                     diagram (so `qNNa.png` = body, `qNNb.png`
//                                     = options table). When the body has
//                                     2+ diagrams, `b` belongs to the body.
//   - Real text options are NEVER image-wired even if a matching file exists.
//
// The transform is pure given the `fileExists` callback. The importer
// supplies a real disk-check; tests can supply a synthetic predicate.

import type { ContentOption } from "@/db/schema/content";

// ── Marker regexes ─────────────────────────────────────────────────────────
// Body markers can appear inline within a paragraph. We tolerate the optional
// letter label (`A`, `B`, …) and a description after the colon. The greedy
// `[^\]]*` matches up to the closing bracket only — markers never contain a
// nested `]` in observed data.
const BODY_MARKER_RE = /\[(DIAGRAM|IMAGE)(?:\s+[A-Z])?(?::\s*([^\]]*?))?\s*\]/g;

// OPTIONS_TABLE marker — at most one per body. Capturing the description for
// alt-text. Sits anywhere in the body (typically appended after the question
// text) and is stripped from the rendered output.
const OPTIONS_TABLE_MARKER_RE = /\[OPTIONS_TABLE(?::\s*([^\]]*?))?\s*\]/;

// Option markers must be the entire option value (after trim). This is what
// distinguishes "this option is a diagram" from "this option text mentions a
// diagram". The audit Section 6 + the CSVs confirm option diagrams always
// show up as the literal string `[IMAGE]`.
const OPTION_MARKER_RE = /^\s*\[(IMAGE|DIAGRAM)(?:\s+[A-Z])?(?::\s*([^\]]*?))?\s*\]\s*$/;

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;

// NSAA papers have a section-letter structure. Each external_id like
// `nsaa_2016_s1_b03` encodes (section, ordinal-within-section); the disk
// uses paper-Q-number (`q21.png`). Map section + ordinal → paperQ.
//
// Two formats coexist:
//   - 2016–2019: 18 per section A-D + E (Advanced, odd-only from Q73)
//   - 2020+:     20 per section A-D, no E section
function nsaaPaperQ(year: number, section: string, ord: number): number | null {
  const sec = section.toLowerCase();
  if (year >= 2020) {
    const offsets: Record<string, number> = { a: 0, b: 20, c: 40, d: 60 };
    if (!(sec in offsets)) return null;
    return offsets[sec]! + ord;
  }
  switch (sec) {
    case "a":
      return ord;
    case "b":
      return 18 + ord;
    case "c":
      return 36 + ord;
    case "d":
      return 54 + ord;
    case "e":
      return 72 + (2 * ord - 1);
    default:
      return null;
  }
}

export type FileExists = (filename: string) => boolean;

export type TransformResult = {
  body: string;
  options: ContentOption[];
  /** Full `/api/content-image/<slug>/<filename>` URL, or null when the
   *  body had no `[OPTIONS_TABLE]` marker. */
  optionsTableImagePath: string | null;
  /** All filenames expected to exist under `<root>/<paperSlug>_images/`. */
  expectedImages: string[];
};

/**
 * Pull the zero-padded paper-Q-number string out of an external_id.
 *   `engaa_2022_s1_q06` → "06"
 *   `nsaa_2016_s1_b03`  → "21"  (B section starts at Q19; b03 = Q21)
 *   `nsaa_2017_s1_e04`  → "79"  (E section odd-only from Q73; e04 = Q79)
 *
 * Returns null when the pattern doesn't match (in which case markers are
 * left alone — we never invent filenames).
 */
export function extractQuestionNumber(externalId: string): string | null {
  // ENGAA-style: trailing `_q<NN>`
  const engaaMatch = /_q(\d+)$/i.exec(externalId);
  if (engaaMatch) {
    const n = Number(engaaMatch[1]);
    if (!Number.isFinite(n) || n < 0) return null;
    return n.toString().padStart(2, "0");
  }
  // NSAA-style: `nsaa_<year>_s1_<section><NN>` where section ∈ a–e.
  const nsaaMatch = /^nsaa_(\d{4})_s1_([a-e])(\d{1,3})$/i.exec(externalId);
  if (nsaaMatch) {
    const year = Number(nsaaMatch[1]);
    const section = nsaaMatch[2]!.toLowerCase();
    const ord = Number(nsaaMatch[3]);
    if (!Number.isFinite(year) || !Number.isFinite(ord) || ord <= 0) return null;
    const paperQ = nsaaPaperQ(year, section, ord);
    if (paperQ === null || !Number.isFinite(paperQ) || paperQ <= 0) return null;
    return paperQ.toString().padStart(2, "0");
  }
  return null;
}

function imageRef(paperSlug: string, filename: string): string {
  return `/api/content-image/${paperSlug}/${filename}`;
}

function safeAlt(raw: string | undefined, fallback: string): string {
  const t = (raw ?? "").trim();
  if (t.length === 0) return fallback;
  // alt text appears inside `![ … ]` — escape any `]` so the markdown
  // parser doesn't terminate early.
  return t.replace(/\]/g, "\\]");
}

/**
 * Resolve the on-disk filename for an OPTIONS_TABLE marker. Tries the
 * canonical Stage H name first, then two legacy patterns. Returns the
 * preferred filename (Stage H) when none exist on disk — the importer will
 * emit a missing-image warning that the user can act on by renaming the
 * file to `qNN_OptionTable.png`.
 */
function resolveOptionsTableFilename(args: {
  qn: string;
  bodyDiagramCount: number;
  fileExists: FileExists | undefined;
}): string {
  const preferred = `q${args.qn}_options.png`;
  const candidates = [preferred, `q${args.qn}_OptionTable.png`, `q${args.qn}_optA.png`];
  // The `qNNb.png` fallback only makes sense when the body has exactly one
  // diagram (so `qNNa.png` = body, `qNNb.png` = table). When the body has 2+
  // diagrams, `b` is the second body diagram, not the table.
  if (args.bodyDiagramCount === 1) candidates.push(`q${args.qn}b.png`);

  // For the legacy `_optA` case we also have to ensure no `_optB` sibling
  // exists — if it does, this question uses per-option diagrams, not a table.
  // (This guard only kicks in when fileExists is supplied.)
  if (args.fileExists) {
    for (const f of candidates) {
      if (!args.fileExists(f)) continue;
      if (f === `q${args.qn}_optA.png` && args.fileExists(`q${args.qn}_optB.png`)) {
        continue;
      }
      return f;
    }
  }
  return preferred;
}

/** Pure body-marker transform (the existing [DIAGRAM]/[IMAGE] logic). */
function transformBodyDiagrams(args: {
  body: string;
  externalId: string;
  paperSlug: string;
}): { body: string; expectedImages: string[] } {
  const qn = extractQuestionNumber(args.externalId);
  if (!qn) return { body: args.body, expectedImages: [] };

  const matches: Array<{ index: number; length: number; desc: string }> = [];
  for (const m of args.body.matchAll(BODY_MARKER_RE)) {
    matches.push({
      index: m.index ?? 0,
      length: m[0].length,
      desc: m[2] ?? "",
    });
  }
  if (matches.length === 0) return { body: args.body, expectedImages: [] };

  const expected: string[] = [];
  let out = "";
  let cursor = 0;
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]!;
    const filename =
      matches.length === 1
        ? `q${qn}.png`
        : `q${qn}${String.fromCharCode(97 + i)}.png`;
    expected.push(filename);
    const alt = safeAlt(m.desc, "Diagram for question");
    out += args.body.slice(cursor, m.index);
    out += `![${alt}](${imageRef(args.paperSlug, filename)})`;
    cursor = m.index + m.length;
  }
  out += args.body.slice(cursor);

  return { body: out, expectedImages: expected };
}

/**
 * Top-level body transform. Handles the OPTIONS_TABLE marker (extracted +
 * stripped from the rendered body, returned as a separate URL) and then
 * runs the inline diagram transform on the residual.
 *
 * Exported for unit tests; the importer uses `transformRow` which composes
 * body + options together.
 */
export function transformBody(args: {
  body: string;
  externalId: string;
  paperSlug: string;
  fileExists?: FileExists;
}): {
  body: string;
  expectedImages: string[];
  optionsTableImagePath: string | null;
} {
  // Pull out the OPTIONS_TABLE marker first (if any), so the inline diagram
  // pass doesn't see it. The marker is stripped from the rendered body.
  const tableMatch = OPTIONS_TABLE_MARKER_RE.exec(args.body);
  let workingBody = args.body;
  if (tableMatch) {
    workingBody =
      args.body.slice(0, tableMatch.index) +
      args.body.slice(tableMatch.index + tableMatch[0].length);
    // Trim trailing whitespace/newlines we may have left where the marker sat.
    workingBody = workingBody.replace(/[\t ]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trimEnd();
  }

  const inline = transformBodyDiagrams({
    body: workingBody,
    externalId: args.externalId,
    paperSlug: args.paperSlug,
  });

  let optionsTableImagePath: string | null = null;
  const expectedImages = [...inline.expectedImages];
  if (tableMatch) {
    const qn = extractQuestionNumber(args.externalId);
    if (qn) {
      const filename = resolveOptionsTableFilename({
        qn,
        bodyDiagramCount: inline.expectedImages.length,
        fileExists: args.fileExists,
      });
      optionsTableImagePath = imageRef(args.paperSlug, filename);
      expectedImages.push(filename);
    }
  }

  return { body: inline.body, expectedImages, optionsTableImagePath };
}

/**
 * Apply the option-marker transform to a single option. Returns the
 * (possibly-rewritten) option body and the expected image filename when the
 * option WAS a diagram.
 */
export function transformOption(args: {
  optionBody: string | undefined;
  optionIndex: number;
  externalId: string;
  paperSlug: string;
}): { body: string | undefined; expectedImage: string | null } {
  const raw = args.optionBody;
  if (raw == null || raw === "") return { body: raw, expectedImage: null };

  const m = OPTION_MARKER_RE.exec(raw);
  if (!m) return { body: raw, expectedImage: null };

  const qn = extractQuestionNumber(args.externalId);
  if (!qn) return { body: raw, expectedImage: null };

  const letter = OPTION_LETTERS[args.optionIndex];
  if (!letter) return { body: raw, expectedImage: null };

  const filename = `q${qn}_opt${letter}.png`;
  const desc = m[2] ?? "";
  const alt = safeAlt(desc, `Diagram for option ${letter}`);
  return {
    body: `![${alt}](${imageRef(args.paperSlug, filename)})`,
    expectedImage: filename,
  };
}

/**
 * Convenience helper for the importer: transform body + every option in a
 * candidate row, returning the rewritten content plus the union of all
 * expected image filenames.
 */
export function transformRow(args: {
  body: string;
  options: ContentOption[];
  externalId: string;
  paperSlug: string;
  fileExists?: FileExists;
}): TransformResult {
  const bodyT = transformBody({
    body: args.body,
    externalId: args.externalId,
    paperSlug: args.paperSlug,
    fileExists: args.fileExists,
  });

  const expected: string[] = [...bodyT.expectedImages];

  const newOptions: ContentOption[] = args.options.map((opt) => {
    const optT = transformOption({
      optionBody: opt.body,
      optionIndex: opt.index,
      externalId: args.externalId,
      paperSlug: args.paperSlug,
    });
    if (optT.expectedImage) expected.push(optT.expectedImage);
    return { ...opt, body: optT.body ?? "" };
  });

  return {
    body: bodyT.body,
    options: newOptions,
    optionsTableImagePath: bodyT.optionsTableImagePath,
    expectedImages: expected,
  };
}

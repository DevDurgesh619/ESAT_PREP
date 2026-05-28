// Stage H — apply marker edits to the real-content CSVs based on the
// per-paper audit (see scripts/audit-options-tables.ts).
//
// Two edit actions per row:
//   - ADD_OPTIONS_TABLE: append `[OPTIONS_TABLE: options table]` to the
//     question_body. The importer's lookup priority (qNN_OptionTable.png →
//     qNN_optA.png alone → qNNb.png when body has 1 [DIAGRAM]) finds the
//     right file across all three legacy conventions.
//   - ENSURE_BODY_DIAGRAMS N: ensure the body contains at least N body
//     [DIAGRAM] markers. If currently has K<N, append (N-K) further markers
//     labelled to continue the sequence (A,B,C,…). Re-running is idempotent.
//
// Every edit was decided by visually inspecting the corresponding PNG files
// (see chat transcript 2026-05-26). The classification is recorded inline
// per row for traceability.
//
// Usage:
//   pnpm tsx scripts/apply-csv-marker-edits.ts            # dry-run (default)
//   pnpm tsx scripts/apply-csv-marker-edits.ts --write    # write files
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";

const QUESTIONS_DIR = path.resolve(
  process.cwd(),
  "All Years CSV(ENGAA and NSAA)/questions",
);

type Action =
  | { kind: "ADD_OPTIONS_TABLE"; desc?: string }
  | { kind: "ENSURE_BODY_DIAGRAMS"; count: number }
  // TRIM_BODY_DIAGRAMS: cap body [DIAGRAM] markers at `count` by removing
  // markers past the Nth (preserves the first N in source order). Used for
  // rows whose CSV originally over-counted body markers vs disk reality.
  | { kind: "TRIM_BODY_DIAGRAMS"; count: number };

// Each entry: paper-slug → list of (externalId, action, note).
const EDITS: Record<
  string,
  Array<{ externalId: string; action: Action; note: string }>
> = {
  engaa_2017_section_1: [
    {
      externalId: "engaa_2017_s1_q14",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "user-renamed q14_OptionTable.png",
    },
  ],
  engaa_2018_section_1: [
    {
      externalId: "engaa_2018_s1_q14",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "q14.png body + q14_OptionTable.png table",
    },
    {
      externalId: "engaa_2018_s1_q24",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "user-renamed q24_OptionTable.png",
    },
  ],
  engaa_2019_section_1: [
    {
      externalId: "engaa_2019_s1_q04",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "user-renamed q04_OptionTable.png",
    },
    {
      externalId: "engaa_2019_s1_q10",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "q10a.png body + q10_OptionTable.png table",
    },
    {
      externalId: "engaa_2019_s1_q12",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "user-renamed q12_OptionTable.png",
    },
  ],
  engaa_2020_section_1: [
    {
      externalId: "engaa_2020_s1_q06",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "user-renamed q06_OptionTable.png",
    },
    {
      externalId: "engaa_2020_s1_q08",
      action: { kind: "ADD_OPTIONS_TABLE" },
      note: "q08a.png body + q08b.png table (legacy qNNb fallback)",
    },
  ],
  engaa_2021_section_1: [
    {
      externalId: "engaa_2021_s1_q05",
      action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 },
      note: "q05a + q05b both body diagrams (per user)",
    },
    {
      externalId: "engaa_2021_s1_q06",
      action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 },
      note: "q06a + q06b both body diagrams (per user)",
    },
  ],
  nsaa_2016_section_1: [
    { externalId: "nsaa_2016_s1_b03", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q21_optA = options table (8 rows A-H)" },
    { externalId: "nsaa_2016_s1_b11", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q29_optA = options table" },
    { externalId: "nsaa_2016_s1_b13", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q31_optA = options table" },
    { externalId: "nsaa_2016_s1_b14", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q32_optA = options table" },
    { externalId: "nsaa_2016_s1_c08", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q44_optA = options table" },
    { externalId: "nsaa_2016_s1_d04", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q58a+b body, q58_optA = options table" },
    { externalId: "nsaa_2016_s1_d18", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q72_optA = options table" },
    { externalId: "nsaa_2016_s1_d10", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q64a/b = DNA-strand reference tables (body)" },
    // residual fixes after 2026-05-26 reimport:
    { externalId: "nsaa_2016_s1_b15", action: { kind: "TRIM_BODY_DIAGRAMS", count: 0 }, note: "q33 has 5 per-option diagrams; body has NO body diagram (drop stale [DIAGRAM])" },
    { externalId: "nsaa_2016_s1_c07", action: { kind: "TRIM_BODY_DIAGRAMS", count: 1 }, note: "q43.png single body image; CSV had 2 stale markers" },
    { externalId: "nsaa_2016_s1_d04", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q58a/b multi-body; CSV had 1; the existing [OPTIONS_TABLE] handles q58_optA" },
  ],
  nsaa_2017_section_1: [
    { externalId: "nsaa_2017_s1_c09", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q45_optA = options table" },
    { externalId: "nsaa_2017_s1_c12", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q48a+b body, q48_optA = options table" },
    { externalId: "nsaa_2017_s1_d09", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q63_optA = options table" },
    { externalId: "nsaa_2017_s1_d10", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q64_optA = options table" },
    { externalId: "nsaa_2017_s1_b03", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q21a/b = wave reference tables (body)" },
    { externalId: "nsaa_2017_s1_d15", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 4 }, note: "q69a=control diagram + q69b/c/d=three result graphs (all body)" },
    // residual fixes:
    { externalId: "nsaa_2017_s1_d02", action: { kind: "TRIM_BODY_DIAGRAMS", count: 0 }, note: "q56 has 6 per-option diagrams (no body); drop stale body [DIAGRAM]" },
    { externalId: "nsaa_2017_s1_d11", action: { kind: "TRIM_BODY_DIAGRAMS", count: 1 }, note: "q65.png single body + 5 per-option; CSV had 2 stale body markers" },
  ],
  nsaa_2018_section_1: [
    { externalId: "nsaa_2018_s1_b09", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q27_optA = options table" },
    { externalId: "nsaa_2018_s1_b15", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q33_optA = options table" },
    { externalId: "nsaa_2018_s1_c04", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q40_optA = options table" },
    { externalId: "nsaa_2018_s1_c07", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q43_optA = options table" },
    { externalId: "nsaa_2018_s1_d01", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q55_optA = options table" },
    { externalId: "nsaa_2018_s1_d14", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q68_optA = options table" },
    { externalId: "nsaa_2018_s1_c13", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q49a=chromatogram + q49b=Rf reference table (body)" },
  ],
  nsaa_2019_section_1: [
    { externalId: "nsaa_2019_s1_b01", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q19_optA = options table" },
    { externalId: "nsaa_2019_s1_b02", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q20_optA = options table" },
    { externalId: "nsaa_2019_s1_b04", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q22_optA = options table" },
    { externalId: "nsaa_2019_s1_b10", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q28_optA = options table" },
    { externalId: "nsaa_2019_s1_b12", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q30_optA = options table" },
    { externalId: "nsaa_2019_s1_b15", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q33_optA = options table" },
    { externalId: "nsaa_2019_s1_d08", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q62a body + q62_optA options table" },
    { externalId: "nsaa_2019_s1_c04", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 3 }, note: "q40a/b/c = three mass-spec bar charts (all body)" },
    { externalId: "nsaa_2019_s1_d07", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q61a=apparatus + q61b=graph (body)" },
    { externalId: "nsaa_2019_s1_d09", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q63a=pond apparatus + q63b=axis-options reference table (body)" },
  ],
  // NSAA 2020+ uses 20-per-section (no E). External-ids below correspond to
  // the corrected paperQ mapping (e.g. nsaa_2020_s1_b04 → paperQ=24).
  nsaa_2020_section_1: [
    { externalId: "nsaa_2020_s1_b03", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q23_optA = options table" },
    { externalId: "nsaa_2020_s1_b04", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q24_optA = options table" },
    { externalId: "nsaa_2020_s1_b07", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q27_optA = options table" },
    { externalId: "nsaa_2020_s1_b10", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q30_optA = options table" },
    { externalId: "nsaa_2020_s1_d03", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q63_optA = options table" },
    { externalId: "nsaa_2020_s1_d06", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q66_optA = options table" },
    { externalId: "nsaa_2020_s1_d08", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q68_optA = options table" },
    { externalId: "nsaa_2020_s1_d16", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q76_optA = options table" },
    { externalId: "nsaa_2020_s1_d17", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q77_optA = options table" },
    { externalId: "nsaa_2020_s1_d18", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q78_optA = options table (alone, no body)" },
    { externalId: "nsaa_2020_s1_d19", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 4 }, note: "q79a/b/c=family pedigrees + q79d=key (all body)" },
  ],
  nsaa_2021_section_1: [
    { externalId: "nsaa_2021_s1_b05", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q25_optA = options table" },
    { externalId: "nsaa_2021_s1_b12", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q32_optA = options table" },
    { externalId: "nsaa_2021_s1_c07", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q47_optA = options table" },
    { externalId: "nsaa_2021_s1_c20", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q60_optA = options table" },
    { externalId: "nsaa_2021_s1_d04", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q64.png body + q64_optA = options table (hormone processes)" },
    { externalId: "nsaa_2021_s1_b07", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q27a/b = two spring+load setups (body)" },
    // residual: a05 q05a/q05b multi-body (CSV had 1 marker merging both cylinders)
    { externalId: "nsaa_2021_s1_a05", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q05a=cylinder P + q05b=cylinder Q (multi-body)" },
  ],
  nsaa_2022_section_1: [
    { externalId: "nsaa_2022_s1_b02", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q22_optA = options table (amplitude/frequency)" },
    { externalId: "nsaa_2022_s1_b10", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q30_optA = options table" },
    { externalId: "nsaa_2022_s1_d03", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q63_optA = options table" },
    { externalId: "nsaa_2022_s1_d08", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 4 }, note: "q68a/b/c/d = four fish species drawings (body)" },
  ],
  nsaa_2023_section_1: [
    { externalId: "nsaa_2023_s1_b04", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q24_optA = options table" },
    { externalId: "nsaa_2023_s1_c08", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q48_optA = options table (proton/neutron/electron formulae)" },
    { externalId: "nsaa_2023_s1_d05", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q65_optA = options table" },
    { externalId: "nsaa_2023_s1_d07", action: { kind: "ADD_OPTIONS_TABLE" }, note: "q67_optA = options table" },
    { externalId: "nsaa_2023_s1_c18", action: { kind: "ENSURE_BODY_DIAGRAMS", count: 2 }, note: "q58a=voltmeter cell + q58b=experiment table (body)" },
    // residual: q71.png and q78.png are single-body but CSV over-counted
    { externalId: "nsaa_2023_s1_d11", action: { kind: "TRIM_BODY_DIAGRAMS", count: 1 }, note: "q71.png single body; CSV had 2 stale markers" },
    { externalId: "nsaa_2023_s1_d18", action: { kind: "TRIM_BODY_DIAGRAMS", count: 1 }, note: "q78.png single body; CSV had 2 stale markers" },
  ],
};

const BODY_DIAGRAM_RE = /\[(DIAGRAM|IMAGE)(?:\s+[A-Z])?(?::\s*([^\]]*?))?\s*\]/g;
const OPTIONS_TABLE_RE = /\[OPTIONS_TABLE(?::\s*([^\]]*?))?\s*\]/;

function applyAction(body: string, action: Action): { body: string; changed: boolean } {
  if (action.kind === "ADD_OPTIONS_TABLE") {
    if (OPTIONS_TABLE_RE.test(body)) return { body, changed: false };
    const tail = body.endsWith("\n") ? "" : "\n";
    const desc = action.desc ?? "options table";
    return { body: `${body}${tail}\n[OPTIONS_TABLE: ${desc}]`, changed: true };
  }
  if (action.kind === "ENSURE_BODY_DIAGRAMS") {
    const current = (body.match(BODY_DIAGRAM_RE) ?? []).length;
    if (current >= action.count) return { body, changed: false };
    let next = body;
    const tail = next.endsWith("\n") ? "" : "\n";
    next = `${next}${tail}\n`;
    for (let i = current; i < action.count; i++) {
      const letter = String.fromCharCode(65 + i);
      next += `[DIAGRAM ${letter}: figure ${letter}]\n`;
    }
    return { body: next.trimEnd(), changed: true };
  }
  if (action.kind === "TRIM_BODY_DIAGRAMS") {
    // Re-derive matches with a fresh regex (state not shared across calls).
    const re = new RegExp(BODY_DIAGRAM_RE.source, BODY_DIAGRAM_RE.flags);
    const matches = [...body.matchAll(re)];
    if (matches.length <= action.count) return { body, changed: false };
    let next = body;
    for (let i = matches.length - 1; i >= action.count; i--) {
      const m = matches[i]!;
      const start = m.index ?? 0;
      const end = start + m[0].length;
      next = next.slice(0, start) + next.slice(end);
    }
    // Tidy any double-blank that the removal left behind.
    next = next.replace(/[\t ]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
    return { body: next, changed: true };
  }
  return { body, changed: false };
}

function main() {
  const write = process.argv.includes("--write");
  let totalApplied = 0;
  let totalSkipped = 0;

  for (const [slug, edits] of Object.entries(EDITS)) {
    const csvPath = path.join(QUESTIONS_DIR, `${slug}.csv`);
    if (!fs.existsSync(csvPath)) {
      console.warn(`  [skip] ${slug}: csv not found`);
      continue;
    }
    const raw = fs.readFileSync(csvPath, "utf8");
    const records = parse(raw, {
      columns: true,
      skip_empty_lines: true,
      trim: false,
      bom: true,
      relax_quotes: false,
    }) as Array<Record<string, string>>;
    const headers = records.length > 0 ? Object.keys(records[0]!) : [];

    console.log(`\n=== ${slug} (${records.length} rows) ===`);
    const byId = new Map<string, Record<string, string>>();
    for (const r of records) byId.set(r["content_item_external_id"]!, r);

    let applied = 0;
    for (const edit of edits) {
      const row = byId.get(edit.externalId);
      if (!row) {
        console.warn(`  [missing row] ${edit.externalId} — skipping`);
        totalSkipped += 1;
        continue;
      }
      const beforeBody = row["question_body"] ?? "";
      const { body: afterBody, changed } = applyAction(beforeBody, edit.action);
      if (!changed) {
        console.log(`  [no-op]   ${edit.externalId} (${edit.note})`);
        totalSkipped += 1;
        continue;
      }
      row["question_body"] = afterBody;
      const summary =
        edit.action.kind === "ADD_OPTIONS_TABLE"
          ? "added [OPTIONS_TABLE]"
          : `ensured ${edit.action.count} [DIAGRAM] marker(s)`;
      console.log(`  [edit]    ${edit.externalId}: ${summary} — ${edit.note}`);
      applied += 1;
      totalApplied += 1;
    }

    if (applied === 0) {
      console.log(`  (no changes to write)`);
      continue;
    }

    if (write) {
      // Re-stringify with the original header order. csv-stringify quotes
      // fields containing commas/quotes/newlines as needed; matches the
      // input convention.
      const out = stringify(records, {
        header: true,
        columns: headers,
        quoted_string: true,
        record_delimiter: "\n",
      });
      fs.writeFileSync(csvPath, out, "utf8");
      console.log(`  ✏️  wrote ${applied} edits to ${path.basename(csvPath)}`);
    }
  }

  console.log(
    `\n———\n${totalApplied} edits applied${write ? " (written)" : " (dry-run; pass --write to persist)"}, ${totalSkipped} skipped.`,
  );
}

main();

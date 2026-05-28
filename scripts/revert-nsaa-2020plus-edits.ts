// One-off — revert the marker edits I applied earlier to NSAA 2020-2023 rows
// under the incorrect 18-per-section mapping. The previous edit script appended:
//   `\n\n[OPTIONS_TABLE: options table]` for ADD_OPTIONS_TABLE rows
//   `\n\n[DIAGRAM <L>: figure <L>]\n…` for ENSURE_BODY_DIAGRAMS rows
// Both patterns are recognizable suffixes that we strip here.
//
// Usage:
//   pnpm tsx scripts/revert-nsaa-2020plus-edits.ts            # dry-run
//   pnpm tsx scripts/revert-nsaa-2020plus-edits.ts --write    # write
import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";

const QUESTIONS_DIR = path.resolve(
  process.cwd(),
  "All Years CSV(ENGAA and NSAA)/questions",
);

// External-ids previously edited under the wrong mapping.
const TARGETS: Record<string, string[]> = {
  nsaa_2020_section_1: [
    "nsaa_2020_s1_a01",
    "nsaa_2020_s1_b05",
    "nsaa_2020_s1_b06",
    "nsaa_2020_s1_b09",
    "nsaa_2020_s1_b12",
    "nsaa_2020_s1_d09",
    "nsaa_2020_s1_d12",
    "nsaa_2020_s1_d14",
    "nsaa_2020_s1_d20",
    "nsaa_2020_s1_d03",
  ],
  nsaa_2021_section_1: [
    "nsaa_2021_s1_a07",
    "nsaa_2021_s1_b07",
    "nsaa_2021_s1_b14",
    "nsaa_2021_s1_c11",
    "nsaa_2021_s1_d06",
    "nsaa_2021_s1_d10",
    "nsaa_2021_s1_a05",
    "nsaa_2021_s1_b09",
  ],
  nsaa_2022_section_1: [
    "nsaa_2022_s1_b04",
    "nsaa_2022_s1_b12",
    "nsaa_2022_s1_d09",
    "nsaa_2022_s1_b09",
    "nsaa_2022_s1_b18",
    "nsaa_2022_s1_d14",
  ],
  nsaa_2023_section_1: [
    "nsaa_2023_s1_b06",
    "nsaa_2023_s1_c12",
    "nsaa_2023_s1_d11",
    "nsaa_2023_s1_d13",
    "nsaa_2023_s1_b11",
    "nsaa_2023_s1_d04",
    "nsaa_2023_s1_d08",
  ],
};

// Strip trailing markers matching exact patterns I previously appended.
// Run in order: OPTIONS_TABLE first (always appended last), then any chain
// of `[DIAGRAM <L>: figure <L>]` from the very end.
const TRAILING_OT_RE = /\n*\[OPTIONS_TABLE:\s*options table\]\s*$/;
const TRAILING_DIAGRAM_RE =
  /(\n*\[DIAGRAM\s+[A-Z]:\s*figure\s+[A-Z]\]\s*)+$/;

function stripAppendedMarkers(body: string): { body: string; changed: boolean } {
  let next = body;
  let changed = false;
  if (TRAILING_OT_RE.test(next)) {
    next = next.replace(TRAILING_OT_RE, "");
    changed = true;
  }
  if (TRAILING_DIAGRAM_RE.test(next)) {
    next = next.replace(TRAILING_DIAGRAM_RE, "");
    changed = true;
  }
  next = next.trimEnd();
  return { body: next, changed };
}

function main() {
  const write = process.argv.includes("--write");
  let total = 0;
  for (const [slug, ids] of Object.entries(TARGETS)) {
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
    const idSet = new Set(ids);
    let applied = 0;

    console.log(`\n=== ${slug} ===`);
    for (const r of records) {
      const id = r["content_item_external_id"];
      if (!id || !idSet.has(id)) continue;
      const before = r["question_body"] ?? "";
      const { body, changed } = stripAppendedMarkers(before);
      if (!changed) {
        console.log(`  [no-op]  ${id}`);
        continue;
      }
      r["question_body"] = body;
      console.log(`  [revert] ${id} (-${before.length - body.length} chars)`);
      applied += 1;
      total += 1;
    }
    if (applied > 0 && write) {
      const out = stringify(records, {
        header: true,
        columns: headers,
        quoted_string: true,
        record_delimiter: "\n",
      });
      fs.writeFileSync(csvPath, out, "utf8");
      console.log(`  ✏️  wrote ${applied} reverts to ${path.basename(csvPath)}`);
    }
  }
  console.log(
    `\n———\n${total} reverts${write ? " (written)" : " (dry-run; pass --write to persist)"}.`,
  );
}

main();

// One-off — find "which statements are true" questions whose options look
// like "1 only", "1 and 2 only", "2 and 3 only", "1, 2 and 3" etc.
// For each such question, check whether the body actually CONTAINS the
// numbered statements (inline text, or via an existing diagram / options-
// table image). When neither is present, the question is missing the
// reference list — the student sees option labels without knowing what
// 1, 2, 3 refer to.
//
// Output: per-paper list of (external_id, status, options) so the user can
// extract the missing statement-list image and re-import.
//
// Usage: pnpm tsx scripts/audit-statement-list-questions.ts
import "./load-env";
import { Pool } from "pg";

type OptionRow = { index: number; body?: string };

// Strict "statement-list" pattern: an option that REFERS to numbered
// statements rather than being itself a numeric answer. Must contain a
// statement-list keyword ("only", "and", "none of them", "all of them")
// AND only small digits (1-4) for the references.
//
// Matches:   "1 only", "2 only", "1 and 2 only", "1, 2 and 3", "1, 2, 3 and 4",
//            "none of them", "all of them"
// Rejects:   "6", "10", "162.5", "1000", "0.01", "1500" (pure numeric answers)
function isCombinatorialOption(text: string | undefined): boolean {
  if (!text) return false;
  const t = text.trim().toLowerCase().replace(/[*_`]/g, "");
  if (t.length === 0 || t.length > 40) return false;

  // Aggregate option labels: "none of them" / "all of them".
  if (/^(none|all)\s+of\s+them$/.test(t)) return true;

  // Must contain "only" or " and " — keywords that signal a statement-list
  // option. This excludes pure numeric answers like "6", "162.5", "1000".
  if (!/(\bonly\b|\band\b)/.test(t)) return false;

  // Strip allowed list connectives + small digits + "only" and check the
  // remainder is empty. Allows "1, 2 and 3", "1 and 2 only", etc.
  const stripped = t
    .replace(/\bonly\b/g, "")
    .replace(/\band\b/g, "")
    .replace(/[,]/g, "")
    .replace(/\s+/g, "")
    .replace(/[1-4]+/g, "");
  return stripped.length === 0;
}

// Numbered statements in body — at least two of "1." / "1)" / "(1)" /
// "1:" at line starts or after a blank line.
function bodyHasNumberedStatements(body: string): boolean {
  // Match either "1." style or "**1.**" markdown-bold style at line starts /
  // after a blank line. The dot/bracket can be followed by closing bold then
  // whitespace then a non-ws char (the statement text).
  const re = /(?:^|\n)\s*(?:\*\*|__)?\(?[1-4]\)?[.):](?:\*\*|__)?\s+\S/g;
  const matches = body.match(re);
  return (matches?.length ?? 0) >= 2;
}

function bodyHasImage(body: string): boolean {
  return /!\[[^\]]*\]\([^)]+\)/.test(body);
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL not set");
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  const { rows } = await pool.query<{
    external_id: string;
    status: string;
    question_body: string;
    options_table_image_path: string | null;
    options: OptionRow[];
  }>(`
    SELECT ci.external_id,
           ci.status::text                  AS status,
           civ.question_body                AS question_body,
           civ.options_table_image_path     AS options_table_image_path,
           civ.options                      AS options
      FROM content_item ci
      JOIN content_item_version civ ON civ.id = ci.current_version_id
     WHERE ci.external_id IS NOT NULL
     ORDER BY ci.external_id
  `);

  type Finding = {
    externalId: string;
    status: string;
    options: string[];
    hasBodyStatements: boolean;
    hasBodyImage: boolean;
    hasOptionsTable: boolean;
  };

  const findings: Finding[] = [];

  for (const r of rows) {
    const opts = r.options ?? [];
    if (opts.length === 0) continue;
    const combinatorialCount = opts.filter((o) =>
      isCombinatorialOption(o.body),
    ).length;
    // Require at least 3 combinatorial options out of the row to qualify —
    // a single "1 only" inside a numeric-answer question shouldn't trip the
    // detector.
    if (combinatorialCount < 3) continue;

    findings.push({
      externalId: r.external_id,
      status: r.status,
      options: opts.map((o) => (o.body ?? "").trim()),
      hasBodyStatements: bodyHasNumberedStatements(r.question_body),
      hasBodyImage: bodyHasImage(r.question_body),
      hasOptionsTable: !!r.options_table_image_path,
    });
  }

  await pool.end();

  // Group: missing context vs has context.
  const missing = findings.filter(
    (f) => !f.hasBodyStatements && !f.hasBodyImage && !f.hasOptionsTable,
  );
  const ok = findings.filter(
    (f) => f.hasBodyStatements || f.hasBodyImage || f.hasOptionsTable,
  );

  // eslint-disable-next-line no-console
  console.log(
    `Scanned ${rows.length} questions; ${findings.length} use combinatorial "1 only / 1 and 2 only" options.`,
  );
  console.log(
    `  ${ok.length} have the numbered statements (in body text, diagram, or options-table image) — fine.`,
  );
  console.log(
    `  ${missing.length} are MISSING the statement list — student sees only "1 only / 1 and 2 only" with no context.\n`,
  );

  if (missing.length === 0) {
    console.log("Nothing to fix. ✅");
    return;
  }

  const byPaper = new Map<string, Finding[]>();
  for (const f of missing) {
    const paper = f.externalId.replace(/_[a-eq]\d+$/i, "");
    const arr = byPaper.get(paper) ?? [];
    arr.push(f);
    byPaper.set(paper, arr);
  }
  for (const [paper, list] of [...byPaper.entries()].sort()) {
    // Convert paper key like "nsaa_2022_s1" → folder slug "nsaa_2022_section_1".
    const folder = paper.replace(/_s1$/, "_section_1");
    console.log(`=== ${paper} (${list.length}) ===`);
    for (const f of list) {
      const paperQ = mapToPaperQ(f.externalId);
      const fileHint = paperQ
        ? `→ extract as ${folder}_images/q${paperQ}.png`
        : "";
      console.log(
        `  ${f.externalId.padEnd(28)} [${f.status.padEnd(10)}] ${fileHint}`,
      );
      console.log(
        `    options: ${f.options.join(" | ")}`,
      );
    }
  }
}

// Mirror src/lib/content/marker-transform.ts:nsaaPaperQ (sec offsets).
function mapToPaperQ(externalId: string): string | null {
  const eng = /_q(\d+)$/i.exec(externalId);
  if (eng) return eng[1]!.padStart(2, "0");
  const nsaa = /^nsaa_(\d{4})_s1_([a-e])(\d{1,3})$/i.exec(externalId);
  if (!nsaa) return null;
  const year = Number(nsaa[1]);
  const sec = nsaa[2]!.toLowerCase();
  const ord = Number(nsaa[3]);
  let pq: number;
  if (year >= 2020) {
    const off: Record<string, number> = { a: 0, b: 20, c: 40, d: 60 };
    pq = (off[sec] ?? -1) + ord;
  } else {
    if (sec === "a") pq = ord;
    else if (sec === "b") pq = 18 + ord;
    else if (sec === "c") pq = 36 + ord;
    else if (sec === "d") pq = 54 + ord;
    else if (sec === "e") pq = 72 + (2 * ord - 1);
    else pq = -1;
  }
  return pq > 0 ? pq.toString().padStart(2, "0") : null;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

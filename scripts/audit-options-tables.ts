// Stage H — audit which CSV rows need an `[OPTIONS_TABLE]` marker added
// to their question_body. Compares disk reality (the images folder for each
// paper) against the current CSV body markers. Prints a per-paper report to
// stdout with the external_ids that the user should edit.
//
// Usage: pnpm tsx scripts/audit-options-tables.ts
//
// Disk patterns recognised per question N (zero-padded):
//   qNN.png                         → single body diagram
//   qNNa.png / qNNb.png / …         → multi-diagram body OR body+table
//   qNN_OptionTable.png             → Stage H canonical options-table
//   qNN_optA.png alone              → NSAA legacy options-table
//   qNN_optA.png + qNN_optB.png …   → per-option diagrams
//
// The script reads the CSV via the existing parser so external_id resolution
// matches the importer exactly.
import "./load-env";
import fs from "node:fs";
import path from "node:path";
import { parseCsvFile } from "./import-content/parser";
import { extractQuestionNumber } from "@/lib/content/marker-transform";

const QUESTIONS_DIR = path.resolve(
  process.cwd(),
  "All Years CSV(ENGAA and NSAA)/questions",
);

type DiskClass =
  | "single"       // qNN.png
  | "multi"        // qNNa, qNNb, [qNNc, …]
  | "table_canon"  // qNN_OptionTable.png
  | "table_legacy_optA" // qNN_optA.png with no _optB sibling
  | "per_option";  // qNN_optA + qNN_optB [+ _optC, …]

type DiskInfo = {
  classes: Set<DiskClass>;
  bodyCount: number; // 1 for single, >=2 for multi
  hasTableCandidate: boolean;
  files: string[];
};

function classifyQuestionFiles(allFiles: string[], qn: string): DiskInfo {
  const re = new RegExp(`^q${qn}(?:([a-z])|_(?:OptionTable|opt([A-H])))?\\.png$`);
  const matched: string[] = [];
  let bodySingle = false;
  const bodyLetters: string[] = [];
  let hasCanonTable = false;
  const optLetters: string[] = [];
  for (const f of allFiles) {
    const m = re.exec(f);
    if (!m) continue;
    matched.push(f);
    if (m[1]) {
      bodyLetters.push(m[1]);
    } else if (m[2]) {
      optLetters.push(m[2]);
    } else if (f.endsWith("_OptionTable.png")) {
      hasCanonTable = true;
    } else {
      bodySingle = true;
    }
  }
  const classes = new Set<DiskClass>();
  if (bodySingle) classes.add("single");
  if (bodyLetters.length >= 1) classes.add("multi");
  if (hasCanonTable) classes.add("table_canon");
  if (optLetters.length === 1 && optLetters[0] === "A") classes.add("table_legacy_optA");
  if (optLetters.length >= 2) classes.add("per_option");

  const bodyCount = bodySingle ? 1 : bodyLetters.length;
  const hasTableCandidate =
    classes.has("table_canon") || classes.has("table_legacy_optA");

  return { classes, bodyCount, hasTableCandidate, files: matched };
}

function countBodyDiagramMarkers(body: string): number {
  // Same regex as marker-transform.BODY_MARKER_RE but without /g — count by iterating.
  const re = /\[(DIAGRAM|IMAGE)(?:\s+[A-Z])?(?::\s*([^\]]*?))?\s*\]/g;
  let n = 0;
  while (re.exec(body) !== null) n += 1;
  return n;
}

function hasOptionsTableMarker(body: string): boolean {
  return /\[OPTIONS_TABLE(?::\s*([^\]]*?))?\s*\]/.test(body);
}

type Finding =
  | { kind: "missing_options_table"; externalId: string; qn: string; files: string[] }
  | { kind: "body_marker_count_mismatch"; externalId: string; qn: string; csvCount: number; diskBodyCount: number; files: string[] }
  | { kind: "ok_table_already_marked"; externalId: string; qn: string }
  | { kind: "ok_multi_body"; externalId: string; qn: string }
  | { kind: "ok_per_option"; externalId: string; qn: string }
  | { kind: "no_disk_files"; externalId: string; qn: string };

function auditPaper(paperSlug: string): {
  paperSlug: string;
  csvRows: number;
  diskFiles: number;
  findings: Finding[];
  imageFolderExists: boolean;
} {
  const csvPath = path.join(QUESTIONS_DIR, `${paperSlug}.csv`);
  const imagesDir = path.join(QUESTIONS_DIR, `${paperSlug}_images`);
  const findings: Finding[] = [];
  if (!fs.existsSync(csvPath)) {
    return { paperSlug, csvRows: 0, diskFiles: 0, findings, imageFolderExists: false };
  }
  const imageFolderExists = fs.existsSync(imagesDir);
  const allDiskFiles = imageFolderExists
    ? fs.readdirSync(imagesDir).filter((f) => f.endsWith(".png"))
    : [];
  const parse = parseCsvFile(csvPath);

  for (const row of parse.rows) {
    const externalId = row.content_item_external_id;
    const qn = extractQuestionNumber(externalId);
    if (!qn) continue;
    const disk = classifyQuestionFiles(allDiskFiles, qn);

    const csvBodyCount = countBodyDiagramMarkers(row.question_body);
    const csvHasTable = hasOptionsTableMarker(row.question_body);

    if (disk.files.length === 0) {
      // No images on disk for this Q. If CSV body has markers, we'd have
      // warned at import time. Skip silently here.
      continue;
    }

    // Case 1: disk has table candidate, CSV body lacks [OPTIONS_TABLE] marker.
    if (disk.hasTableCandidate && !csvHasTable) {
      findings.push({
        kind: "missing_options_table",
        externalId,
        qn,
        files: disk.files,
      });
      continue;
    }

    // Case 2: disk has body-letter files (qNNa/qNNb) that don't match CSV marker count.
    // body+table case (1 body marker + 1 table file as qNNb.png) is handled
    // separately — when CSV has [OPTIONS_TABLE], qNNb.png is the table, so
    // we expect csvBodyCount = 1 and disk.bodyCount = 1 with qNNb.png ALSO present
    // as a table candidate. Here disk.bodyCount counts qNNa + qNNb as 2 body files,
    // which is correct ONLY when both are body diagrams.
    if (disk.classes.has("multi") && !disk.hasTableCandidate) {
      // multi-diagram body: CSV body marker count should equal disk.bodyCount.
      if (csvBodyCount !== disk.bodyCount) {
        findings.push({
          kind: "body_marker_count_mismatch",
          externalId,
          qn,
          csvCount: csvBodyCount,
          diskBodyCount: disk.bodyCount,
          files: disk.files,
        });
      } else {
        findings.push({ kind: "ok_multi_body", externalId, qn });
      }
      continue;
    }

    // Case 3: CSV already marks [OPTIONS_TABLE] and disk has a matching file.
    if (csvHasTable && disk.hasTableCandidate) {
      findings.push({ kind: "ok_table_already_marked", externalId, qn });
      continue;
    }

    // Case 4: per-option diagrams (no further action needed).
    if (disk.classes.has("per_option")) {
      findings.push({ kind: "ok_per_option", externalId, qn });
      continue;
    }
  }

  return {
    paperSlug,
    csvRows: parse.rows.length,
    diskFiles: allDiskFiles.length,
    findings,
    imageFolderExists,
  };
}

async function main() {
  const papers = fs
    .readdirSync(QUESTIONS_DIR)
    .filter((n) => n.endsWith(".csv"))
    .map((n) => n.replace(/\.csv$/, ""))
    .sort();

  let totalActionNeeded = 0;
  for (const paper of papers) {
    const r = auditPaper(paper);
    const missing = r.findings.filter((f) => f.kind === "missing_options_table");
    const mismatch = r.findings.filter((f) => f.kind === "body_marker_count_mismatch");
    const okTable = r.findings.filter((f) => f.kind === "ok_table_already_marked");
    const okMulti = r.findings.filter((f) => f.kind === "ok_multi_body");
    const okOpt = r.findings.filter((f) => f.kind === "ok_per_option");

    if (missing.length === 0 && mismatch.length === 0 && okTable.length === 0) {
      // eslint-disable-next-line no-console
      console.log(`\n${paper}: ${r.csvRows} rows, ${r.diskFiles} disk files — no findings.`);
      continue;
    }
    // eslint-disable-next-line no-console
    console.log(
      `\n=== ${paper} === (${r.csvRows} rows, ${r.diskFiles} disk files${r.imageFolderExists ? "" : ", NO IMAGE FOLDER"})`,
    );

    if (missing.length > 0) {
      // eslint-disable-next-line no-console
      console.log(`  ➕ Add [OPTIONS_TABLE: …] to ${missing.length} row(s):`);
      for (const f of missing) {
        if (f.kind === "missing_options_table") {
          // eslint-disable-next-line no-console
          console.log(`     ${f.externalId}  (disk: ${f.files.join(", ")})`);
          totalActionNeeded += 1;
        }
      }
    }

    if (mismatch.length > 0) {
      // eslint-disable-next-line no-console
      console.log(`  ⚠️  Body-marker count mismatch — review ${mismatch.length} row(s):`);
      for (const f of mismatch) {
        if (f.kind === "body_marker_count_mismatch") {
          // eslint-disable-next-line no-console
          console.log(
            `     ${f.externalId}  (CSV has ${f.csvCount} marker(s), disk has ${f.diskBodyCount} body file(s): ${f.files.join(", ")})`,
          );
          totalActionNeeded += 1;
        }
      }
    }

    if (okTable.length > 0) {
      // eslint-disable-next-line no-console
      console.log(`  ✅ Already marked: ${okTable.length} row(s)`);
    }
    if (okMulti.length > 0) {
      // eslint-disable-next-line no-console
      console.log(`  ✅ Multi-body sane: ${okMulti.length} row(s)`);
    }
    if (okOpt.length > 0) {
      // eslint-disable-next-line no-console
      console.log(`  ✅ Per-option sane: ${okOpt.length} row(s)`);
    }
  }

  // eslint-disable-next-line no-console
  console.log(
    `\n———\n${totalActionNeeded} row(s) need CSV edits before next import pass.`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

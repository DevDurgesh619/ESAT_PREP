import type { ImportSummary } from "./importer";
import type { ParseResult } from "./parser";

export function printSummary(parse: ParseResult, summary: ImportSummary): void {
  // eslint-disable-next-line no-console
  console.log("");
  // eslint-disable-next-line no-console
  console.log(`CSV parse: ${parse.rows.length} valid rows, ${parse.errors.length} parse error(s)`);
  for (const e of parse.errors) {
    // eslint-disable-next-line no-console
    console.log(`  parse-error line ${e.lineNumber} ${e.externalId ?? ""}: ${e.message}`);
  }

  // eslint-disable-next-line no-console
  console.log("");
  // eslint-disable-next-line no-console
  console.log(
    `Import: ${summary.inserted} inserted | ${summary.updated} updated | ${summary.unchanged} unchanged | ${summary.errored} errored`,
  );
  for (const o of summary.outcomes) {
    if (o.result !== "errored") continue;
    // eslint-disable-next-line no-console
    console.log(`  errored ${o.externalId}: ${o.error}`);
  }

  if (summary.imagesExpected > 0 || summary.imageWarnings.length > 0) {
    // eslint-disable-next-line no-console
    console.log("");
    // eslint-disable-next-line no-console
    console.log(
      `Diagrams: ${summary.imagesPresent}/${summary.imagesExpected} present (${summary.imageWarnings.length} missing)`,
    );
    for (const w of summary.imageWarnings) {
      // eslint-disable-next-line no-console
      console.log(`  missing ${w.externalId}: ${w.filename}`);
    }
  }
}

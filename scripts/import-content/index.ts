// CLI entrypoint: pnpm tsx scripts/import-content/index.ts <csv-path> [--strict]
//
// Stage H — when the CSV filename ends with `_section_1.csv`, the importer
// derives `paperSlug` (filename minus `.csv`) and `imagesRoot` (the CSV's
// directory) so inline `[DIAGRAM]` / `[IMAGE]` markers get rewritten to
// `/api/content-image/<paperSlug>/<filename>` and file-existence is verified.
import "../load-env";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema/users";
import { parseCsvFile } from "./parser";
import { importRows } from "./importer";
import { printSummary } from "./reporter";

async function pickImporterUserId(): Promise<string> {
  // Prefer an admin user; fall back to any user. Bulk imports require at
  // least one user to attribute version authorship to (FK NOT NULL on
  // ContentItemVersion.created_by).
  const adminRows = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "admin"))
    .limit(1);
  if (adminRows[0]) return adminRows[0].id;

  const anyRows = await db.select({ id: users.id }).from(users).limit(1);
  if (anyRows[0]) return anyRows[0].id;

  throw new Error(
    "No users in the database. Sign up at least one user and promote with scripts/make-admin.ts before running an import.",
  );
}

async function main() {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const csvPath = args.filter((a) => !a.startsWith("--"))[0];
  if (!csvPath) {
    console.error(
      "Usage: pnpm tsx scripts/import-content/index.ts <csv-path> [--strict]",
    );
    process.exit(2);
  }

  const importerUserId = await pickImporterUserId();
  // eslint-disable-next-line no-console
  console.log(`Parsing ${csvPath}…`);
  const parse = parseCsvFile(csvPath);
  if (strict && parse.errors.length > 0) {
    printSummary(parse, {
      inserted: 0,
      updated: 0,
      unchanged: 0,
      errored: 0,
      outcomes: [],
      imageWarnings: [],
      imagesExpected: 0,
      imagesPresent: 0,
    });
    process.exit(1);
  }

  // Stage H — auto-derive paper-slug + images-root from the CSV path.
  const csvBase = path.basename(csvPath, ".csv");
  const paperSlug = csvBase.endsWith("_section_1") ? csvBase : undefined;
  const imagesRoot = paperSlug ? path.dirname(path.resolve(csvPath)) : undefined;

  // eslint-disable-next-line no-console
  console.log(
    `Importing ${parse.rows.length} rows (importer=${importerUserId.slice(0, 8)}…${paperSlug ? `, paper=${paperSlug}` : ""})…`,
  );
  const summary = await importRows(parse.rows, {
    strict,
    importerUserId,
    paperSlug,
    imagesRoot,
  });
  printSummary(parse, summary);
  process.exit(summary.errored > 0 || parse.errors.length > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

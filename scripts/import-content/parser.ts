// CSV → CsvRow[] using csv-parse + Zod row-shape validation.
import { readFileSync } from "node:fs";
import { parse } from "csv-parse/sync";
import { csvRowSchema, type CsvRow } from "@/lib/content/csv-shape";

export type ParseResult = {
  rows: CsvRow[];
  errors: { lineNumber: number; externalId?: string; message: string }[];
};

export function parseCsvFile(path: string): ParseResult {
  const raw = readFileSync(path, "utf8");
  // csv-parse returns string-keyed records when columns: true.
  const records = parse(raw, {
    columns: true,
    skip_empty_lines: true,
    trim: false, // trim handled per-field by Zod preprocess
    bom: true,
    relax_quotes: false,
  }) as Record<string, string>[];

  const rows: CsvRow[] = [];
  const errors: ParseResult["errors"] = [];

  records.forEach((rec, idx) => {
    // Line number is 1-based; +2 accounts for the header row + 1-based indexing.
    const lineNumber = idx + 2;
    const parsed = csvRowSchema.safeParse(rec);
    if (!parsed.success) {
      errors.push({
        lineNumber,
        externalId: typeof rec["content_item_external_id"] === "string"
          ? rec["content_item_external_id"]
          : undefined,
        message: parsed.error.issues
          .map((i) => `${i.path.join(".") || "(row)"}: ${i.message}`)
          .join("; "),
      });
      return;
    }
    rows.push(parsed.data);
  });

  return { rows, errors };
}

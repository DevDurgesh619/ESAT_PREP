// One-off — scan every active content_item_version for `/api/content-image/`
// URLs in question_body, options_table_image_path, and per-option bodies.
// For each URL, verify the file exists on disk. Print missing references
// grouped by externalId.
//
// Usage: pnpm tsx scripts/audit-missing-images.ts
import "./load-env";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";

const CONTENT_IMAGES_ROOT =
  process.env.CONTENT_IMAGES_ROOT ??
  path.resolve("All Years CSV(ENGAA and NSAA)/questions");
const URL_PREFIX = "/api/content-image/";

type OptionRow = { body?: string };

function* extractUrls(text: string): Generator<string> {
  const re = /\(\/api\/content-image\/([^)]+)\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    yield m[1]!;
  }
}

function urlToDiskPath(suffix: string): string {
  // suffix = "<paper-slug>/<filename>"
  const decoded = suffix
    .split("/")
    .map((s) => decodeURIComponent(s))
    .join("/");
  const [slug, ...rest] = decoded.split("/");
  if (!slug || rest.length === 0) return "";
  return path.join(CONTENT_IMAGES_ROOT, `${slug}_images`, rest.join("/"));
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

  type Miss = { externalId: string; status: string; url: string; disk: string; where: string };
  const missing: Miss[] = [];
  let totalUrls = 0;

  for (const r of rows) {
    const refs: Array<{ url: string; where: string }> = [];
    for (const u of extractUrls(r.question_body)) {
      refs.push({ url: u, where: "body" });
    }
    if (r.options_table_image_path) {
      const suffix = r.options_table_image_path.startsWith(URL_PREFIX)
        ? r.options_table_image_path.slice(URL_PREFIX.length)
        : null;
      if (suffix) refs.push({ url: suffix, where: "options_table" });
    }
    for (const opt of r.options ?? []) {
      if (!opt.body) continue;
      for (const u of extractUrls(opt.body)) {
        refs.push({ url: u, where: "option" });
      }
    }
    for (const ref of refs) {
      totalUrls += 1;
      const disk = urlToDiskPath(ref.url);
      if (!disk) continue;
      if (!fs.existsSync(disk)) {
        missing.push({
          externalId: r.external_id,
          status: r.status,
          url: ref.url,
          disk,
          where: ref.where,
        });
      }
    }
  }

  await pool.end();

  // eslint-disable-next-line no-console
  console.log(`Scanned ${rows.length} content_item_versions, ${totalUrls} image URLs.`);
  if (missing.length === 0) {
    console.log("All referenced images exist on disk. ✅");
    return;
  }
  // eslint-disable-next-line no-console
  console.log(`\n${missing.length} missing URLs:\n`);
  const byPaper = new Map<string, Miss[]>();
  for (const m of missing) {
    const paper = m.externalId.replace(/_[a-eq]\d+$/i, "");
    const arr = byPaper.get(paper) ?? [];
    arr.push(m);
    byPaper.set(paper, arr);
  }
  for (const [paper, list] of [...byPaper.entries()].sort()) {
    console.log(`=== ${paper} (${list.length}) ===`);
    for (const m of list) {
      console.log(
        `  ${m.externalId.padEnd(28)} [${m.status.padEnd(10)}] ${m.where.padEnd(13)} ${m.url}`,
      );
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

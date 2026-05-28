// Uploads every diagram PNG/JPG under `<CONTENT_IMAGES_ROOT>/*_images/` to
// Vercel Blob with a deterministic public pathname `<paper-slug>/<filename>`.
//
// Idempotent: if a file with the same pathname already exists in Blob the
// SDK overwrites it (allowOverwrite: true). Pathnames are stable, so the
// /api/content-image redirect pattern stays the same after re-runs.
//
// Requires BLOB_READ_WRITE_TOKEN in env. Run from your laptop once images
// change; the production app only ever reads from Blob in production.
import "./load-env";
import { put } from "@vercel/blob";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve, extname } from "node:path";

const ROOT = resolve(
  process.cwd(),
  process.env.CONTENT_IMAGES_ROOT ?? "All Years CSV(ENGAA and NSAA)/questions",
);

const TOKEN =
  process.env.BLOB_READ_WRITE_TOKEN ?? process.env.BLOB_RW_TOKEN ?? "";

const ALLOWED_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".svg"]);
const CONTENT_TYPE: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

async function main(): Promise<void> {
  if (!TOKEN) {
    throw new Error(
      "BLOB_READ_WRITE_TOKEN missing. Run `vercel env pull` and source it, or paste inline.",
    );
  }

  // Find every `<slug>_images/` directory under ROOT.
  const entries = readdirSync(ROOT, { withFileTypes: true });
  const imageDirs = entries
    .filter((e) => e.isDirectory() && e.name.endsWith("_images"))
    .map((e) => ({
      slug: e.name.replace(/_images$/, ""),
      dir: join(ROOT, e.name),
    }));

  if (imageDirs.length === 0) {
    console.log(`No *_images/ directories under ${ROOT}. Nothing to upload.`);
    return;
  }

  console.log(`Found ${imageDirs.length} paper image directories.`);

  let total = 0;
  let uploaded = 0;
  let skipped = 0;
  const sampleUrls: string[] = [];

  for (const { slug, dir } of imageDirs) {
    const files = readdirSync(dir)
      .filter((f) => ALLOWED_EXT.has(extname(f).toLowerCase()))
      .filter((f) => {
        try {
          return statSync(join(dir, f)).isFile();
        } catch {
          return false;
        }
      });

    if (files.length === 0) {
      console.log(`  ${slug}: (no images)`);
      continue;
    }

    process.stdout.write(`  ${slug}: ${files.length} files`);
    for (const file of files) {
      total++;
      const buf = readFileSync(join(dir, file));
      const pathname = `${slug}/${file}`;
      const ct = CONTENT_TYPE[extname(file).toLowerCase()] ?? "application/octet-stream";
      try {
        const result = await put(pathname, buf, {
          access: "public",
          token: TOKEN,
          contentType: ct,
          allowOverwrite: true,
          addRandomSuffix: false,
        });
        uploaded++;
        if (sampleUrls.length < 3) sampleUrls.push(result.url);
      } catch (e) {
        skipped++;
        console.error(`\n    ! upload failed: ${pathname}`, (e as Error).message);
      }
    }
    process.stdout.write(" ✓\n");
  }

  console.log("");
  console.log(`Summary: ${uploaded}/${total} uploaded, ${skipped} failed.`);
  if (sampleUrls.length > 0) {
    console.log("Sample URLs:");
    for (const u of sampleUrls) console.log(`  ${u}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

// Serves question/option diagrams.
//
// Two backends:
//   * Production / preview (when BLOB_READ_WRITE_TOKEN is set): redirect
//     to the Vercel Blob public URL. The blob URL is derived from the
//     same pathname pattern the upload script wrote.
//   * Local dev / any env without a Blob token: read from the gitignored
//     on-disk root at <CONTENT_IMAGES_ROOT>/<paper-slug>_images/<file>.
//
// URL shape:   /api/content-image/<paper-slug>/<filename>
//
// Hard rules (both backends):
//   - Path-traversal guard: rejects ".." or path separators in paper-slug.
//   - Allow-list of extensions (png/jpg/jpeg/svg/webp). Anything else → 404.
//   - Long, immutable cache: bumping a diagram requires renaming the file.
import { NextResponse } from "next/server";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

const DEFAULT_ROOT = "All Years CSV(ENGAA and NSAA)/questions";

const ALLOWED_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

const LONG_CACHE = "public, max-age=31536000, immutable";

function resolveImagesRoot(): string {
  const configured = process.env.CONTENT_IMAGES_ROOT ?? DEFAULT_ROOT;
  return path.resolve(process.cwd(), configured);
}

// Vercel Blob public-host pattern: <storeId>.public.blob.vercel-storage.com,
// where storeId is the segment immediately after `vercel_blob_rw_` in the
// token, lowercased. Compute once per Lambda warm instance.
let blobPublicHost: string | null | undefined;
function getBlobPublicHost(): string | null {
  if (blobPublicHost !== undefined) return blobPublicHost;
  const token = process.env.BLOB_READ_WRITE_TOKEN;
  if (!token) {
    blobPublicHost = null;
    return null;
  }
  // Tokens look like `vercel_blob_rw_<storeId>_<rest>`. Split on `_`, the
  // storeId is the 4th part (index 3).
  const parts = token.split("_");
  if (parts.length < 5 || parts[0] !== "vercel" || parts[1] !== "blob") {
    blobPublicHost = null;
    return null;
  }
  const storeId = parts[3]!.toLowerCase();
  blobPublicHost = `${storeId}.public.blob.vercel-storage.com`;
  return blobPublicHost;
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path: parts } = await ctx.params;
  if (!Array.isArray(parts) || parts.length < 2) {
    return new NextResponse("not found", { status: 404 });
  }

  const paperSlug = parts[0]!;
  const fileParts = parts.slice(1).map((s) => decodeURIComponent(s));
  const requestedFile = fileParts.join("/");

  if (/[\\/]|\.\./.test(paperSlug) || paperSlug.length === 0) {
    return new NextResponse("forbidden", { status: 403 });
  }

  const ext = path.extname(requestedFile).toLowerCase();
  const contentType = ALLOWED_EXT[ext];
  if (!contentType) {
    return new NextResponse("not found", { status: 404 });
  }

  // ─── Production: redirect to Vercel Blob ────────────────────────────────
  const blobHost = getBlobPublicHost();
  if (blobHost) {
    const blobUrl = `https://${blobHost}/${paperSlug}/${requestedFile}`;
    return NextResponse.redirect(blobUrl, {
      status: 307,
      headers: { "Cache-Control": LONG_CACHE },
    });
  }

  // ─── Dev: read from disk ────────────────────────────────────────────────
  const root = resolveImagesRoot();
  const paperImagesDir = path.resolve(root, `${paperSlug}_images`);
  const resolvedFile = path.resolve(paperImagesDir, requestedFile);

  const sep = path.sep;
  const inDir =
    resolvedFile === paperImagesDir ||
    resolvedFile.startsWith(paperImagesDir + sep);
  const dirInRoot =
    paperImagesDir === root || paperImagesDir.startsWith(root + sep);
  if (!inDir || !dirInRoot) {
    return new NextResponse("forbidden", { status: 403 });
  }

  try {
    const s = await stat(resolvedFile);
    if (!s.isFile()) return new NextResponse("not found", { status: 404 });
  } catch {
    return new NextResponse("not found", { status: 404 });
  }

  let realFile: string;
  let realRoot: string;
  try {
    realFile = await realpath(resolvedFile);
    realRoot = await realpath(root);
  } catch {
    return new NextResponse("not found", { status: 404 });
  }
  if (realFile !== realRoot && !realFile.startsWith(realRoot + path.sep)) {
    return new NextResponse("forbidden", { status: 403 });
  }

  let buf: Buffer;
  try {
    buf = await readFile(realFile);
  } catch {
    return new NextResponse("not found", { status: 404 });
  }

  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": LONG_CACHE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

// Stage H — serves question/option diagrams from a gitignored on-disk root.
//
// URL shape:   /api/content-image/<paper-slug>/<filename>
// Resolves to: <CONTENT_IMAGES_ROOT>/<paper-slug>_images/<filename>
//
// Hard rules:
//   - Path-traversal guard: every resolved path MUST live under
//     `<root>/<paper-slug>_images/`. Otherwise 403.
//   - Allow-list of extensions (png/jpg/jpeg/svg/webp). Anything else → 404.
//   - paper-slug containing separators or `..` → 403 before touching disk.
//   - 404 on missing file. Never throw; never echo the raw filesystem path.
//   - Long, immutable cache: content version diffs / file renames bump the URL.
//
// The route is dynamic — the on-disk root is environment-dependent and
// Next must not try to prerender it.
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

function resolveImagesRoot(): string {
  const configured = process.env.CONTENT_IMAGES_ROOT ?? DEFAULT_ROOT;
  return path.resolve(process.cwd(), configured);
}

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path: parts } = await ctx.params;
  if (!Array.isArray(parts) || parts.length < 2) {
    return new NextResponse("not found", { status: 404 });
  }

  // Expected shape: [paperSlug, ...fileParts]. The file portion is joined
  // back so a future nested-asset convention still works.
  const paperSlug = parts[0]!;
  const fileParts = parts.slice(1).map((s) => decodeURIComponent(s));
  const requestedFile = fileParts.join("/");

  // Reject paper-slug containing a separator or traversal token before
  // touching the filesystem.
  if (/[\\/]|\.\./.test(paperSlug) || paperSlug.length === 0) {
    return new NextResponse("forbidden", { status: 403 });
  }

  const ext = path.extname(requestedFile).toLowerCase();
  const contentType = ALLOWED_EXT[ext];
  if (!contentType) {
    return new NextResponse("not found", { status: 404 });
  }

  const root = resolveImagesRoot();
  const paperImagesDir = path.resolve(root, `${paperSlug}_images`);
  const resolvedFile = path.resolve(paperImagesDir, requestedFile);

  // Containment (defense in depth): the resolved file MUST live inside
  // `<root>/<paperSlug>_images/`, which MUST itself live inside `<root>`.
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

  // Symlink canonicalization: even if the lexical path containment check
  // passed, a symlink under the images directory could point outside of
  // `<root>`. Re-resolve both paths via realpath and re-check containment.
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
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

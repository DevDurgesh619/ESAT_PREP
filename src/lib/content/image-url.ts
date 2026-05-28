// Stage UI.2 — maps a stored content image_path to the API route that serves
// it from the gitignored content/questions/images/ directory.
//
// Stored paths are relative (e.g. "engaa_2023/q05_circuit.png"). We URL-encode
// each segment but keep the slashes so the [...path] catch-all route receives
// the structure intact.
export function contentImageUrl(imagePath: string): string {
  const clean = imagePath.replace(/^\/+/, "");
  const encoded = clean.split("/").map(encodeURIComponent).join("/");
  return `/api/content-image/${encoded}`;
}

// Resolve the public base URL for verification + reset links.
// Stage B local dev relies on NEXT_PUBLIC_BASE_URL (.env), defaulting to localhost.
export function getBaseUrl(): string {
  return process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
}

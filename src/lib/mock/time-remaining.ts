// Mock-context timer math. Server-canonical: client never reports elapsed
// time; the server recomputes from started_at on every transition.

export { MOCK_TOTAL_TIME_SECONDS } from "./constants";

export function computeTimeRemaining(
  startedAtIso: string,
  totalTimeSeconds: number,
  now: Date = new Date(),
): number {
  const started = new Date(startedAtIso).getTime();
  const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - started) / 1000));
  return Math.max(0, totalTimeSeconds - elapsedSeconds);
}

export function isExpired(
  startedAtIso: string,
  totalTimeSeconds: number,
  now: Date = new Date(),
): boolean {
  return computeTimeRemaining(startedAtIso, totalTimeSeconds, now) <= 0;
}

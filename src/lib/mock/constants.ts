// Shared between client + server. Plain constants, no DB imports.
export const MOCK_TOTAL_QUESTIONS = 27;
export const MOCK_TOTAL_TIME_SECONDS = 2400; // 40 minutes per spec §7.1
export const MOCK_ANTI_REPEAT_DAYS = 30;
export const MOCK_TOPIC_GROUP_CAP = 4;

/**
 * Server-only: returns the mock total-time-seconds for new sessions.
 * Honors process.env.MOCK_TOTAL_TIME_SECONDS_OVERRIDE only when NODE_ENV !==
 * 'production' so the Playwright timer test can use a 5s mock without
 * any production code path being able to short-circuit the spec's 40 min.
 */
export function getMockTotalTimeSeconds(): number {
  if (process.env.NODE_ENV !== "production") {
    const override = process.env.MOCK_TOTAL_TIME_SECONDS_OVERRIDE;
    if (override) {
      const n = Number(override);
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  return MOCK_TOTAL_TIME_SECONDS;
}

// 30/50/20 of 27 = 8.1 / 13.5 / 5.4 → integers: 8 / 14 / 5 (sum = 27).
export const TARGET_BY_BAND = {
  easy: 8,
  medium: 14,
  hard: 5,
} as const;

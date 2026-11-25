export interface SuggestedLimit {
  hours: number;
  minutes: number;
  limitMs: number;
  reason: "historical_reduction" | "today_baseline" | "default";
}

/**
 * Computes a disciplined suggested daily limit based on past usage history.
 * Aims for a 25% reduction from baseline usage, rounded to clean 15-minute increments.
 */
export const suggestDailyLimit = (
  usedTodayMs: number = 0,
  historicalAvgMs?: number
): SuggestedLimit => {
  const baseline = historicalAvgMs && historicalAvgMs > 0 ? historicalAvgMs : usedTodayMs;

  if (baseline <= 0) {
    return {
      hours: 0,
      minutes: 30,
      limitMs: 30 * 60 * 1000,
      reason: "default",
    };
  }

  // 25% reduction target
  const targetMs = baseline * 0.75;
  // Round to nearest 15 minutes (900,000 ms)
  const stepMs = 15 * 60 * 1000;
  const roundedMs = Math.max(stepMs, Math.round(targetMs / stepMs) * stepMs);

  const totalMinutes = Math.round(roundedMs / (60 * 1000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return {
    hours,
    minutes,
    limitMs: roundedMs,
    reason: historicalAvgMs && historicalAvgMs > 0 ? "historical_reduction" : "today_baseline",
  };
};

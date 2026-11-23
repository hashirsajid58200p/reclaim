import { InstalledAppInfo, TrackedApp } from "../types";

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

/**
 * Identifies the top most used installed applications that are not yet tracked.
 */
export const getFrequentlyUsedUntrackedApps = (
  installedApps: InstalledAppInfo[],
  trackedApps: TrackedApp[],
  maxCount: number = 3
): InstalledAppInfo[] => {
  if (!installedApps || installedApps.length === 0) {
    return [];
  }

  const trackedSet = new Set(trackedApps.map((a) => a.packageName));

  return installedApps
    .filter((app) => {
      if (trackedSet.has(app.packageName)) return false;
      if (
        app.packageName === "com.reclaim.app" ||
        app.packageName === "com.blackout.app" ||
        app.packageName === "com.timecell.app"
      )
        return false;
      const lower = app.packageName.toLowerCase();
      if (
        lower.includes("launcher") ||
        lower.includes("systemui") ||
        lower.includes("settings")
      ) {
        return false;
      }
      return (app.usedTodayMs ?? 0) > 0;
    })
    .sort((a, b) => (b.usedTodayMs ?? 0) - (a.usedTodayMs ?? 0))
    .slice(0, maxCount);
};

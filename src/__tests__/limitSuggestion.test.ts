import {
  suggestDailyLimit,
  getFrequentlyUsedUntrackedApps,
} from "../utils/limitSuggestion";
import { InstalledAppInfo, TrackedApp } from "../types";

describe("Limit Suggestion Utility", () => {
  describe("suggestDailyLimit", () => {
    it("returns 30 minutes default when usage is 0 and no history", () => {
      const suggestion = suggestDailyLimit(0, undefined);
      expect(suggestion.hours).toBe(0);
      expect(suggestion.minutes).toBe(30);
      expect(suggestion.limitMs).toBe(30 * 60 * 1000);
      expect(suggestion.reason).toBe("default");
    });

    it("suggests 25% reduction based on today usage rounded to 15m step", () => {
      // 60 minutes today -> 25% reduction is 45 minutes
      const suggestion = suggestDailyLimit(60 * 60 * 1000);
      expect(suggestion.hours).toBe(0);
      expect(suggestion.minutes).toBe(45);
      expect(suggestion.limitMs).toBe(45 * 60 * 1000);
      expect(suggestion.reason).toBe("today_baseline");
    });

    it("prioritizes historical average over today baseline if available", () => {
      // 120 minutes historical average -> 25% reduction is 90 minutes (1h 30m)
      const suggestion = suggestDailyLimit(10 * 60 * 1000, 120 * 60 * 1000);
      expect(suggestion.hours).toBe(1);
      expect(suggestion.minutes).toBe(30);
      expect(suggestion.limitMs).toBe(90 * 60 * 1000);
      expect(suggestion.reason).toBe("historical_reduction");
    });

    it("enforces minimum floor of 15 minutes", () => {
      // 5 minutes today -> target 3.75m -> clamped to minimum 15m
      const suggestion = suggestDailyLimit(5 * 60 * 1000);
      expect(suggestion.limitMs).toBe(15 * 60 * 1000);
      expect(suggestion.minutes).toBe(15);
    });
  });

  describe("getFrequentlyUsedUntrackedApps", () => {
    const installed: InstalledAppInfo[] = [
      { packageName: "com.twitter.android", appName: "X / Twitter", usedTodayMs: 90 * 60 * 1000 },
      { packageName: "com.instagram.android", appName: "Instagram", usedTodayMs: 120 * 60 * 1000 },
      { packageName: "com.youtube.android", appName: "YouTube", usedTodayMs: 60 * 60 * 1000 },
      { packageName: "com.reddit.frontpage", appName: "Reddit", usedTodayMs: 40 * 60 * 1000 },
      { packageName: "com.android.launcher", appName: "Launcher", usedTodayMs: 200 * 60 * 1000 },
      { packageName: "com.reclaim.app", appName: "Reclaim", usedTodayMs: 58 * 60 * 1000 },
      { packageName: "com.blackout.app", appName: "Blackout", usedTodayMs: 55 * 60 * 1000 },
      { packageName: "com.timecell.app", appName: "Time Cell", usedTodayMs: 50 * 60 * 1000 },
    ];

    it("filters out tracked apps and system apps and sorts by usage descending", () => {
      const tracked: TrackedApp[] = [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 60 * 60 * 1000,
          usedTodayMs: 120 * 60 * 1000,
          isLocked: true,
          lockDate: "2026-09-15",
        },
      ];

      const top = getFrequentlyUsedUntrackedApps(installed, tracked, 3);
      expect(top.length).toBe(3);
      // Instagram was filtered because tracked
      // Launcher filtered because system
      // Blackout & Time Cell filtered because self
      // Remaining: Twitter (90m), YouTube (60m), Reddit (40m)
      expect(top[0].packageName).toBe("com.twitter.android");
      expect(top[1].packageName).toBe("com.youtube.android");
      expect(top[2].packageName).toBe("com.reddit.frontpage");
    });
  });
});

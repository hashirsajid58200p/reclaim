import {
  calculateFocusStreak,
  checkNewStreakMilestone,
  updateDurableStreakRecord,
  STREAK_MILESTONES,
} from "../utils/streak";
import { TrackedApp, WeeklyStats } from "../types";

describe("Streak Utility", () => {
  const dummyTrackedApps: TrackedApp[] = [
    {
      packageName: "com.example.app",
      appName: "Example App",
      dailyLimitMs: 60 * 60 * 1000,
      usedTodayMs: 30 * 60 * 1000,
      isLocked: false,
      lockDate: "2026-09-15",
    },
  ];

  describe("calculateFocusStreak", () => {
    it("returns default 1 when weekly stats are empty but tracked apps exist", () => {
      const streak = calculateFocusStreak([], dummyTrackedApps);
      expect(streak).toBe(1);
    });

    it("counts consecutive disciplined days below the threshold", () => {
      const stats: WeeklyStats[] = [
        { day: "Mon", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-08" },
        { day: "Tue", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-09" },
        { day: "Wed", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-10" },
        { day: "Thu", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-11" },
        { day: "Fri", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-12" },
        { day: "Sat", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-13" },
        { day: "Sun", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-14" },
      ];
      const streak = calculateFocusStreak(stats, dummyTrackedApps);
      expect(streak).toBe(7);
    });

    it("stops counting streak when a day exceeds threshold", () => {
      const stats: WeeklyStats[] = [
        { day: "Wed", totalUsageMs: 10 * 3600 * 1000, dateStr: "2026-09-10" }, // Breached
        { day: "Thu", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-11" },
        { day: "Fri", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-12" },
        { day: "Sat", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-13" },
        { day: "Sun", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-14" },
      ];
      const streak = calculateFocusStreak(stats, dummyTrackedApps);
      expect(streak).toBe(4);
    });
  });

  describe("checkNewStreakMilestone", () => {
    it("detects 7-day milestone when not yet celebrated", () => {
      expect(checkNewStreakMilestone(7, 0)).toBe(7);
      expect(checkNewStreakMilestone(8, 0)).toBe(7);
      expect(checkNewStreakMilestone(7, 7)).toBeNull();
    });

    it("detects 30-day milestone when 7-day was celebrated", () => {
      expect(checkNewStreakMilestone(30, 7)).toBe(30);
      expect(checkNewStreakMilestone(35, 7)).toBe(30);
      expect(checkNewStreakMilestone(30, 30)).toBeNull();
    });

    it("detects 100-day milestone when 30-day was celebrated", () => {
      expect(checkNewStreakMilestone(100, 30)).toBe(100);
      expect(checkNewStreakMilestone(105, 30)).toBe(100);
      expect(checkNewStreakMilestone(100, 100)).toBeNull();
    });

    it("returns null if streak is below lowest milestone", () => {
      expect(checkNewStreakMilestone(6, 0)).toBeNull();
    });
  });

  describe("calculateFocusStreak pre-install empty history", () => {
    it("stops counting when past days have 0ms usage instead of inflating to 7 days on Day 1", () => {
      const stats: WeeklyStats[] = [
        { day: "Mon", totalUsageMs: 0, dateStr: "2026-09-08" },
        { day: "Tue", totalUsageMs: 0, dateStr: "2026-09-09" },
        { day: "Wed", totalUsageMs: 0, dateStr: "2026-09-10" },
        { day: "Thu", totalUsageMs: 0, dateStr: "2026-09-11" },
        { day: "Fri", totalUsageMs: 0, dateStr: "2026-09-12" },
        { day: "Sat", totalUsageMs: 0, dateStr: "2026-09-13" },
        { day: "Sun", totalUsageMs: 30 * 60 * 1000, dateStr: "2026-09-14" },
      ];
      expect(calculateFocusStreak(stats, dummyTrackedApps)).toBe(1);
    });
  });

  describe("updateDurableStreakRecord (Phase 2)", () => {
    const compliantWeek: WeeklyStats[] = [
      { day: "Mon", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-08" },
      { day: "Tue", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-09" },
      { day: "Wed", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-10" },
      { day: "Thu", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-11" },
      { day: "Fri", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-12" },
      { day: "Sat", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-13" },
      { day: "Sun", totalUsageMs: 1 * 3600 * 1000, dateStr: "2026-09-14" },
    ];

    it("uses explicit todayStr parameter for daysDiff === 1 consecutive compliant day", () => {
      const record = {
        currentStreak: 3,
        lastActiveDate: "2026-09-13",
        highestMilestoneCelebrated: 0,
      };
      const updated = updateDurableStreakRecord(record, compliantWeek, dummyTrackedApps, "2026-09-14");
      expect(updated.currentStreak).toBe(4);
      expect(updated.lastActiveDate).toBe("2026-09-14");
    });

    it("resets streak to 1 when yesterday exceeded threshold on daysDiff === 1", () => {
      const record = {
        currentStreak: 5,
        lastActiveDate: "2026-09-13",
        highestMilestoneCelebrated: 0,
      };
      const breachedWeek = compliantWeek.map((d, idx) =>
        idx === compliantWeek.length - 2 ? { ...d, totalUsageMs: 10 * 3600 * 1000 } : d
      );
      const updated = updateDurableStreakRecord(record, breachedWeek, dummyTrackedApps, "2026-09-14");
      expect(updated.currentStreak).toBe(1);
      expect(updated.lastActiveDate).toBe("2026-09-14");
    });

    it("resets streak to 1 when daysDiff > 1", () => {
      const record = {
        currentStreak: 9,
        lastActiveDate: "2026-09-10",
        highestMilestoneCelebrated: 7,
      };
      const updated = updateDurableStreakRecord(record, compliantWeek, dummyTrackedApps, "2026-09-14");
      expect(updated.currentStreak).toBe(1);
      expect(updated.lastActiveDate).toBe("2026-09-14");
    });

    it("does NOT inflate streak to 7 on Day 1 (daysDiff === 0) even with rolling window history", () => {
      const record = {
        currentStreak: 1,
        lastActiveDate: "2026-09-14",
        highestMilestoneCelebrated: 0,
      };
      const updated = updateDurableStreakRecord(record, compliantWeek, dummyTrackedApps, "2026-09-14");
      expect(updated.currentStreak).toBe(1);
    });
  });
});

import {
  evaluateDailyBehavior,
  formatDeltaDuration,
  renderMotivationMessage,
} from "../services/motivationEngine";
import { WeeklyStats } from "../types";

describe("Motivation Engine", () => {
  describe("formatDeltaDuration", () => {
    it("formats minutes accurately", () => {
      expect(formatDeltaDuration(35 * 60 * 1000)).toBe("35m");
      expect(formatDeltaDuration(10 * 1000)).toBe("1m"); // Under a minute rounded to 1m
    });

    it("formats exact hours", () => {
      expect(formatDeltaDuration(2 * 60 * 60 * 1000)).toBe("2h");
    });

    it("formats compound hours and minutes", () => {
      expect(formatDeltaDuration(75 * 60 * 1000)).toBe("1h 15m");
    });
  });

  describe("renderMotivationMessage", () => {
    it("interpolates template variables cleanly", () => {
      const rendered = renderMotivationMessage("IMPROVED_MAJOR", {
        deltaText: "45m",
        appName: "Instagram",
      });
      expect(rendered).toBeDefined();
      expect(typeof rendered).toBe("string");
      expect(rendered.length).toBeGreaterThan(0);
      expect(rendered).not.toContain("{delta}");
      expect(rendered).not.toContain("{appName}");
    });

    it("returns default fallback if unknown category is provided", () => {
      const fallback = renderMotivationMessage("NON_EXISTENT_CATEGORY", {});
      expect(fallback).toBe("Focus is the preservation of your finite hours.");
    });
  });

  describe("evaluateDailyBehavior", () => {
    const weeklyStats: WeeklyStats[] = [
      { day: "Mon", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-08" },
      { day: "Tue", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-09" },
      { day: "Wed", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-10" },
      { day: "Thu", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-11" },
      { day: "Fri", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-12" },
      { day: "Sat", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-13" },
      { day: "Sun", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-14" },
    ];

    it("detects IMPROVED_MAJOR when usage dropped by >= 30 minutes", () => {
      const yesterday = 120 * 60 * 1000;
      const today = 60 * 60 * 1000; // 60 min drop
      const evaluation = evaluateDailyBehavior(today, yesterday, weeklyStats, [], 5, 0);

      expect(evaluation.category).toBe("IMPROVED_MAJOR");
      expect(evaluation.headline).toBe("Noticeably less screen time");
      expect(evaluation.deltaMs).toBe(-60 * 60 * 1000);
      expect(evaluation.deltaText).toBe("-1h");
    });

    it("detects DECLINED when usage increased significantly", () => {
      const yesterday = 60 * 60 * 1000;
      const today = 120 * 60 * 1000; // 60 min increase
      const evaluation = evaluateDailyBehavior(today, yesterday, weeklyStats, [], 5, 0);

      expect(evaluation.category).toBe("DECLINED");
      expect(evaluation.headline).toBe("Higher screen time");
      expect(evaluation.deltaMs).toBe(60 * 60 * 1000);
    });

    it("detects STREAK_MILESTONE when crossing a milestone threshold", () => {
      const yesterday = 60 * 60 * 1000;
      const today = 60 * 60 * 1000;
      // Reached 7-day milestone without prior celebration
      const evaluation = evaluateDailyBehavior(today, yesterday, weeklyStats, [], 7, 0);

      expect(evaluation.category).toBe("STREAK_MILESTONE");
      expect(evaluation.headline).toBe("7-day streak");
      expect(evaluation.newMilestone).toBe(7);
    });

    it("does NOT falsely classify Day 2 improvement as DECLINED due to 0ms pre-install days", () => {
      const day2Stats: WeeklyStats[] = [
        { day: "Mon", totalUsageMs: 0, dateStr: "2026-09-08" },
        { day: "Tue", totalUsageMs: 0, dateStr: "2026-09-09" },
        { day: "Wed", totalUsageMs: 0, dateStr: "2026-09-10" },
        { day: "Thu", totalUsageMs: 0, dateStr: "2026-09-11" },
        { day: "Fri", totalUsageMs: 0, dateStr: "2026-09-12" },
        { day: "Sat", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-13" },
        { day: "Sun", totalUsageMs: 105 * 60 * 1000, dateStr: "2026-09-14" },
      ];
      const evaluation = evaluateDailyBehavior(
        105 * 60 * 1000,
        2 * 3600 * 1000,
        day2Stats,
        [],
        2,
        0
      );
      expect(evaluation.category).toBe("IMPROVED_MINOR");
      expect(evaluation.category).not.toBe("DECLINED");
    });
  });
});

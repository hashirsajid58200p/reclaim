jest.mock("react-native", () => ({
  Share: {
    share: jest.fn(),
    sharedAction: "sharedAction",
  },
}));
jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(),
}));
jest.mock("expo-print", () => ({
  printToFileAsync: jest.fn(),
}));
jest.mock("expo-sharing", () => ({
  isAvailableAsync: jest.fn().mockResolvedValue(true),
  shareAsync: jest.fn(),
}));

import { generateTextReport, LedgerExportData } from "../services/exportService";

describe("Export Service - generateTextReport", () => {
  it("formats a clean minimal text report without ASCII banners or telemetry filler", () => {
    const data: LedgerExportData = {
      streakDays: 14,
      weeklyUsage: [
        { day: "Mon", totalUsageMs: 2 * 3600 * 1000, dateStr: "2026-09-08" },
        { day: "Tue", totalUsageMs: 3 * 3600 * 1000, dateStr: "2026-09-09" },
        { day: "Wed", totalUsageMs: 2.5 * 3600 * 1000, dateStr: "2026-09-10" },
      ],
      trackedApps: [
        {
          packageName: "com.instagram.android",
          appName: "Instagram",
          dailyLimitMs: 45 * 60 * 1000,
          usedTodayMs: 30 * 60 * 1000,
          isLocked: false,
          lockDate: "2026-09-15",
        },
        {
          packageName: "com.twitter.android",
          appName: "X",
          dailyLimitMs: 30 * 60 * 1000,
          usedTodayMs: 30 * 60 * 1000,
          isLocked: true,
          lockDate: "2026-09-15",
        },
      ],
    };

    const report = generateTextReport(data);

    expect(report).toContain("Blackout — Screen time report");
    expect(report).toContain("Focus streak: 14 days");
    expect(report).toContain("Instagram: 30m / 45m (Active)");
    expect(report).toContain("X: 30m / 30m (Locked)");
    expect(report).not.toContain("====");
    expect(report).not.toContain("----");
    expect(report).not.toContain("[ 1.");
    expect(report).not.toContain("Zero telemetry");
    expect(report).not.toContain("Intentional Screen Limits");
  });

  it("handles empty tracked apps cleanly", () => {
    const data: LedgerExportData = {
      streakDays: 3,
      weeklyUsage: [],
      trackedApps: [],
    };

    const report = generateTextReport(data);
    expect(report).toContain("No apps limited.");
  });
});

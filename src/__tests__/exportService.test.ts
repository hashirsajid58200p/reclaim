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
  it("formats text report with monospace dividers, header, and metrics", () => {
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

    expect(report).toContain("TIME CELL // DISCIPLINE LEDGER & USAGE REPORT");
    expect(report).toContain("Focus Streak        : 14 DAYS UNBROKEN");
    expect(report).toContain("Instagram");
    expect(report).toContain("X");
    expect(report).toContain("LOCKED");
    expect(report).toContain("ACTIVE");
    expect(report).toContain("Time Cell — Analog-Calm Digital Wellbeing & Intentional Restraint");
  });

  it("handles empty tracked apps cleanly", () => {
    const data: LedgerExportData = {
      streakDays: 3,
      weeklyUsage: [],
      trackedApps: [],
    };

    const report = generateTextReport(data);
    expect(report).toContain("No applications currently monitored under daily allowance.");
  });
});

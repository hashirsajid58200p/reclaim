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

import {
  generateTextReport,
  generateRangePdfHtml,
  LedgerExportData,
  RangeExportData,
} from "../services/exportService";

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

describe("Export Service - generateRangePdfHtml minimal editorial output", () => {
  it("renders warm-cream masthead, subtle hairlines, tabular mono figures, and zero bulky AI slop", () => {
    const from = new Date(2026, 9, 7);
    const to = new Date(2026, 9, 8);
    const rangeData: RangeExportData = {
      fromDate: from,
      toDate: to,
      days: [
        {
          date: from,
          dateStr: "Wed, 7 Oct 2026",
          shortDateStr: "7 Oct",
          dayName: "Wed",
          totalUsageMs: 90 * 60 * 1000,
          apps: [
            { packageName: "com.instagram.android", appName: "Instagram", usedMs: 60 * 60 * 1000 },
            { packageName: "com.twitter.android", appName: "X", usedMs: 30 * 60 * 1000 },
          ],
        },
        {
          date: to,
          dateStr: "Thu, 8 Oct 2026",
          shortDateStr: "8 Oct",
          dayName: "Thu",
          totalUsageMs: 0,
          isUnavailable: true,
          apps: [],
        },
      ],
    };

    const html = generateRangePdfHtml(rangeData, "#E8A08F");

    expect(html).toContain("background-color: #FAF9F5;");
    expect(html).toContain("background-color: #FFFFFF;");
    expect(html).toContain("border-bottom: 1px solid #E6E3DA;");
    expect(html).toContain("color: #181715;");
    expect(html).toContain("font-variant-numeric: tabular-nums;");
    expect(html).toContain("font-size: 17px;");
    expect(html).toContain("font-size: 14px;");
    expect(html).toContain("border-radius: 8px;");
    expect(html).toContain('"SF Mono", "Space Mono", ui-monospace, monospace');
    expect(html).toContain("1h 30m");
    expect(html).toContain("History unavailable");
    expect(html).toContain("#E8A08F");
    expect(html).not.toContain("report-badge");
    expect(html).not.toContain("text-transform: uppercase");
    expect(html).not.toContain("app-pill");
    expect(html).not.toContain("Zero telemetry");
  });

  it("renders empty range cleanly without fabricated usage", () => {
    const day = new Date(2026, 9, 7);
    const html = generateRangePdfHtml({
      fromDate: day,
      toDate: day,
      days: [
        {
          date: day,
          dateStr: "Wed, 7 Oct 2026",
          shortDateStr: "7 Oct",
          dayName: "Wed",
          totalUsageMs: 0,
          apps: [],
        },
      ],
    });

    expect(html).toContain("No app usage recorded in this range.");
    expect(html).toContain("No usage recorded");
  });
});

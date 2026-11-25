import {
  formatDuration,
  formatPdfFilename,
  RangeDayRecord,
  generateRangePdfHtml,
} from "../services/exportService";

describe("Stats Screen Redesign - Specifications & Logic", () => {
  describe("Requirement 9: App Visibility Threshold (> 60,000 ms)", () => {
    const filterQualifyingApps = <T extends { usedMs: number }>(apps: T[]): T[] => {
      return apps.filter((app) => app.usedMs > 60000);
    };

    it("strictly hides apps with <= 60,000 ms and keeps apps with > 60,000 ms", () => {
      const apps = [
        { name: "Brief 20s", usedMs: 20 * 1000 },
        { name: "Brief 59s", usedMs: 59 * 1000 },
        { name: "Exactly 60s", usedMs: 60 * 1000 },
        { name: "Eligible 61s", usedMs: 61 * 1000 },
        { name: "Eligible 2m", usedMs: 120 * 1000 },
        { name: "Eligible 1h 46m", usedMs: (1 * 3600 + 46 * 60) * 1000 },
      ];

      const qualifying = filterQualifyingApps(apps);
      expect(qualifying.map((a) => a.name)).toEqual([
        "Eligible 61s",
        "Eligible 2m",
        "Eligible 1h 46m",
      ]);
      expect(qualifying.find((a) => a.name === "Brief 20s")).toBeUndefined();
      expect(qualifying.find((a) => a.name === "Brief 59s")).toBeUndefined();
      expect(qualifying.find((a) => a.name === "Exactly 60s")).toBeUndefined();
    });

    it("preserves underlying total screen time when sub-minute apps are excluded from UI display", () => {
      const allDayApps = [
        { name: "Instagram", usedMs: 106 * 60 * 1000 }, // 1h 46m
        { name: "Mob Control", usedMs: 103 * 60 * 1000 }, // 1h 43m
        { name: "Quick Check", usedMs: 30 * 1000 }, // 30s (hidden from UI)
      ];

      const trueTotal = allDayApps.reduce((acc, a) => acc + a.usedMs, 0);
      const displayedApps = filterQualifyingApps(allDayApps);

      expect(displayedApps.length).toBe(2);
      expect(trueTotal).toBe(106 * 60 * 1000 + 103 * 60 * 1000 + 30 * 1000);
      expect(formatDuration(trueTotal)).toBe("3h 30m");
    });
  });

  describe("Requirement 6: Duration Formatting", () => {
    it("formats durations without decimal hours and zero-pads minutes under hours", () => {
      expect(formatDuration(6 * 3600 * 1000 + 6 * 60 * 1000)).toBe("6h 06m");
      expect(formatDuration(11 * 3600 * 1000 + 13 * 60 * 1000)).toBe("11h 13m");
      expect(formatDuration(1 * 3600 * 1000 + 46 * 60 * 1000)).toBe("1h 46m");
      expect(formatDuration(56 * 60 * 1000)).toBe("56m");
      expect(formatDuration(17 * 60 * 1000)).toBe("17m");
      expect(formatDuration(0)).toBe("0m");
    });

    it("formats sub-minute durations in seconds for reports", () => {
      expect(formatDuration(42 * 1000)).toBe("42s");
      expect(formatDuration(15 * 1000)).toBe("15s");
    });
  });

  describe("Requirement 20: PDF Filename Exact Requirement", () => {
    it("formats same-day filename matching approved spec: Screen Time (7 Oct-7 Oct).pdf", () => {
      const from = new Date(2026, 9, 7); // 7 Oct 2026
      const to = new Date(2026, 9, 7);
      expect(formatPdfFilename(from, to)).toBe("Screen Time (7 Oct-7 Oct).pdf");
    });

    it("formats multi-day same-year filename matching approved spec: Screen Time (DATE_FROM-DATE_TO).pdf", () => {
      const from = new Date(2026, 8, 8); // 8 Sep 2026
      const to = new Date(2026, 9, 7); // 7 Oct 2026
      expect(formatPdfFilename(from, to)).toBe("Screen Time (8 Sep-7 Oct).pdf");
    });

    it("includes years when range crosses years: Screen Time (28 Dec 2026-3 Jan 2027).pdf", () => {
      const from = new Date(2026, 11, 28); // 28 Dec 2026
      const to = new Date(2027, 0, 3); // 3 Jan 2027
      expect(formatPdfFilename(from, to)).toBe("Screen Time (28 Dec 2026-3 Jan 2027).pdf");
    });
  });

  describe("Requirement 21: Complete Range PDF HTML Generation", () => {
    it("generates complete HTML with Reclaim branding, metrics, charts, and complete app breakdown", () => {
      const from = new Date(2026, 9, 7);
      const to = new Date(2026, 9, 7);
      const days: RangeDayRecord[] = [
        {
          date: from,
          dateStr: "Wed, 7 Oct 2026",
          shortDateStr: "7 Oct",
          dayName: "Wed",
          totalUsageMs: 6 * 3600 * 1000 + 6 * 60 * 1000,
          apps: [
            { packageName: "com.instagram.android", appName: "Instagram", usedMs: 106 * 60 * 1000 },
            { packageName: "com.vincentb.MobControl", appName: "Mob Control", usedMs: 103 * 60 * 1000 },
            { packageName: "com.quick.check", appName: "Quick Note", usedMs: 42 * 1000 }, // 42s sub-minute app
          ],
        },
      ];

      const html = generateRangePdfHtml({
        fromDate: from,
        toDate: to,
        days,
        accentColor: "#EDB075",
      });

      expect(html).toContain("Reclaim");
      expect(html).toContain("Screen time report");
      expect(html).toContain("6h 06m");
      expect(html).toContain("Instagram");
      expect(html).toContain("Mob Control");
      expect(html).toContain("Quick Note");
      expect(html).toContain("42s"); // sub-minute app included with seconds!
      expect(html).not.toContain("Daily trend");
      expect(html).toContain("App usage");
      expect(html).toContain("Apps opened");
      expect(html).toContain('class="bar-inner"');
      expect(html).not.toContain("Generated on-device");

      const multiDayHtml = generateRangePdfHtml({
        fromDate: from,
        toDate: new Date(2026, 9, 8),
        days: [
          ...days,
          {
            date: new Date(2026, 9, 8),
            dateStr: "Thu, 8 Oct 2026",
            shortDateStr: "8 Oct",
            dayName: "Thu",
            totalUsageMs: 2 * 3600 * 1000,
            apps: [],
          },
        ],
        accentColor: "#EDB075",
      });
      expect(multiDayHtml).toContain("Daily trend");
      expect(multiDayHtml).toContain("Daily avg");
      expect(multiDayHtml).toContain("Peak day");
      expect(html).not.toContain("report-badge");
      expect(html).not.toContain("text-transform: uppercase");
      expect(html).not.toContain("app-pill");
      expect(html).not.toContain("Intentional Screen Limits");
    });
  });
});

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

let mockCacheDir: string | null = "file:///mock/cache/";
jest.mock("expo-file-system/legacy", () => ({
  get cacheDirectory() {
    return mockCacheDir;
  },
  documentDirectory: "file:///mock/documents/",
  copyAsync: jest.fn().mockResolvedValue(undefined),
  deleteAsync: jest.fn().mockResolvedValue(undefined),
  getInfoAsync: jest.fn().mockResolvedValue({ exists: false }),
}));

import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import {
  ExportService,
  generateTextReport,
  generateRangePdfHtml,
  normalizeExportRange,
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

    expect(report).toContain("Reclaim — Screen time report");
    expect(report).toMatch(/Generated \d{4}-\d{2}-\d{2} \d{2}:\d{2}/);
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
  it("renders semantic HTML5 landmarks, tabular Inter figures, CSS custom properties, and zero grey or SpaceMono", () => {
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
            {
              packageName: "com.instagram.android",
              appName: "Instagram",
              usedMs: 60 * 60 * 1000,
              iconBase64: "iVBORw0KGgo=",
            },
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

    // Document metadata & landmarks
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('<meta name="color-scheme" content="light" />');
    expect(html).toContain('<header class="masthead">');
    expect(html).toContain("<main>");
    expect(html).not.toContain("Generated on-device");

    // Sequential headings (h1 -> h2)
    expect(html).toContain('<h1 class="brand-name">Reclaim</h1>');
    expect(html).toContain("<h2 ");
    expect(html).not.toContain("<h3");
    expect(html).not.toContain("<h4");

    // Cardless editorial PDF layout: smooth SVG area/line trend chart + aligned 4-col app rows without divider lines
    expect(html).toContain("max-inline-size: none;");
    expect(html).toContain("margin: 12mm 10mm;");
    expect(html).toContain("grid-template-columns: repeat(4, minmax(0, 1fr));");
    expect(html).toContain("inline-size: 52px;");
    expect(html).toContain('class="trend-svg"');
    expect(html).toContain('id="trendAreaFill"');
    expect(html).toContain('class="apps-grid"');
    expect(html).toContain('class="apps-row"');
    expect(html).toContain('class="app-item"');
    expect(html).toContain('class="app-item-head"');
    expect(html).toContain('class="app-item-text"');
    expect(html).toContain('<img class="app-icon" src="data:image/png;base64,iVBORw0KGgo="');
    expect(html).toContain('<div class="app-icon-fallback" aria-hidden="true">X</div>');
    expect(html).toContain('class="bar-track"');
    expect(html).toContain('class="bar-inner"');
    expect(html.indexOf("Instagram")).toBeLessThan(html.indexOf('<div class="app-icon-fallback" aria-hidden="true">X</div>'));
    expect(html).not.toContain('class="card-section"');
    expect(html).not.toContain('class="app-card"');
    expect(html).not.toContain("<table");

    // Modern CSS tokens, logical properties & print rules (without collapsing A4 layout)
    expect(html).toContain(":root {");
    expect(html).toContain("--bg-page: #FFFFFF;");
    expect(html).toContain("--bg-canvas: #FAF9F5;");
    expect(html).toContain("--text-primary: #181715;");
    expect(html).toContain("--border-subtle: #E6E3DA;");
    expect(html).toContain("--accent: #E8A08F;");
    expect(html).not.toContain("@container (width < 600px)");
    expect(html).toContain("margin-block-end:");
    expect(html).toContain("padding-inline:");
    expect(html).not.toContain("border-block-end:");
    expect(html).not.toContain("border-inline-start:");
    expect(html).toContain("@page");
    expect(html).toContain("@media print");

    // Tabular Inter typography & D MMM YYYY date consistency
    expect(html).toContain("font-variant-numeric: tabular-nums;");
    expect(html).toContain('font-feature-settings: "tnum" 1;');
    expect(html).toContain('<time datetime="2026-10-07">7 Oct 2026</time>');
    expect(html).toContain('<time datetime="2026-10-08">8 Oct 2026</time>');
    expect(html).toContain("1h 30m");
    expect(html).toContain("Daily trend");
    expect(html).toContain("Apps opened");
    expect(html).not.toContain("2 opened");
    expect(html).not.toContain('class="section-note"');

    // Zero SpaceMono, zero disallowed greys, zero AI slop
    expect(html).not.toMatch(/Space\s*Mono|ui-monospace|"SF Mono"/i);
    ["#F4F2EC", "#0C0C0B", "#121211", "#F2F0E9", "#EAE7DF", "#9F9D98", "#8F8D88", "#121212"].forEach(
      (bannedHex) => {
        expect(html.toUpperCase()).not.toContain(bannedHex);
      }
    );
    expect(html).not.toContain("report-badge");
    expect(html).not.toContain("text-transform: uppercase");
    expect(html).not.toContain("app-pill");
    expect(html).not.toContain("Zero telemetry");
  });

  it("falls back to Glacier #9CBFF0 when accentHex is omitted or invalid", () => {
    const day = new Date(2026, 9, 7);
    const html = generateRangePdfHtml(
      {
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
      },
      "invalid-hex"
    );

    expect(html).toContain("--accent: #9CBFF0;");
    expect(html).toContain("--accent-ink: #315D94;");
  });

  it("renders empty range cleanly and skips unopened background apps (openCount === 0)", () => {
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
          apps: [
            {
              packageName: "com.bg.service",
              appName: "Background Daemon",
              usedMs: 120000,
              openCount: 0,
            },
          ],
        },
      ],
    });

    expect(html).toContain("No opened apps recorded.");
    expect(html).not.toContain("Background Daemon");
    expect(html).not.toContain('id="daily-trend-heading"');
    expect(html).toContain("Apps opened");
  });

  it("syncs PDF surface palette to active dark/light mode and colorTheme, and embeds safe cat data URIs", () => {
    const day = new Date(2026, 9, 7);
    const baseData: RangeExportData = {
      fromDate: day,
      toDate: day,
      days: [
        {
          date: day,
          dateStr: "Wed, 7 Oct 2026",
          shortDateStr: "7 Oct",
          dayName: "Wed",
          totalUsageMs: 45 * 60 * 1000,
          apps: [{ packageName: "com.example", appName: "Example", usedMs: 45 * 60 * 1000 }],
        },
      ],
    };

    const darkGlacierHtml = generateRangePdfHtml(
      {
        ...baseData,
        colorTheme: "glacier",
        isDark: true,
        catImageDataUri: "data:image/png;base64,iVBORw0KGgo=",
      },
      "#9CBFF0"
    );

    expect(darkGlacierHtml).toContain('<meta name="color-scheme" content="dark" />');
    expect(darkGlacierHtml).toContain("--bg-page: #161A22;");
    expect(darkGlacierHtml).toContain("--bg-canvas: #1F242F;");
    expect(darkGlacierHtml).toContain("--accent: #9CBFF0;");
    expect(darkGlacierHtml).toContain('<rect x="4" y="4" width="248" height="248" rx="61" fill="#EEF4FB" />');
    expect(darkGlacierHtml).toContain('<img class="masthead-cat" src="data:image/png;base64,iVBORw0KGgo="');

    const lightCoralHtml = generateRangePdfHtml(
      {
        ...baseData,
        colorTheme: "coral",
        isDark: false,
        catImageDataUri: "javascript:alert(1)",
      },
      "#E8A08F"
    );

    expect(lightCoralHtml).toContain('<meta name="color-scheme" content="light" />');
    expect(lightCoralHtml).toContain("--bg-page: #FFFDFC;");
    expect(lightCoralHtml).toContain("--bg-canvas: #FAF0EC;");
    expect(lightCoralHtml).toContain('<rect x="4" y="4" width="248" height="248" rx="61" fill="#3B231E" />');
    expect(lightCoralHtml).not.toContain("javascript:alert(1)");
    expect(lightCoralHtml).not.toContain('class="masthead-cat"');
  });
});

describe("Export Service - normalizeExportRange & generateRangePdf Cleanup (Phase 2)", () => {
  const setCacheDir = (val: string | null) => {
    mockCacheDir = val;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    setCacheDir("file:///mock/cache/");
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: false });
    (FileSystem.copyAsync as jest.Mock).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as jest.Mock).mockResolvedValue(undefined);
  });

  afterAll(() => {
    setCacheDir("file:///mock/cache/");
  });

  it("normalizes from to 00:00:00.000 and to to 23:59:59.999 and clamps inverted ranges", () => {
    const oct5 = new Date(2026, 9, 5, 14, 30, 12, 500);
    const oct10 = new Date(2026, 9, 10, 11, 15, 0, 0);
    const oct12 = new Date(2026, 9, 12, 9, 0, 0, 0);

    const res1 = normalizeExportRange("from", oct5, oct10, oct12);
    expect(res1.from.getHours()).toBe(0);
    expect(res1.from.getMinutes()).toBe(0);
    expect(res1.from.getSeconds()).toBe(0);
    expect(res1.from.getMilliseconds()).toBe(0);
    expect(res1.to.getHours()).toBe(23);
    expect(res1.to.getMinutes()).toBe(59);
    expect(res1.to.getSeconds()).toBe(59);
    expect(res1.to.getMilliseconds()).toBe(999);

    // Inverted: from > to clamps to to endOfDay(from)
    const resFromAfterTo = normalizeExportRange("from", oct12, oct5, oct10);
    expect(resFromAfterTo.from.getDate()).toBe(12);
    expect(resFromAfterTo.to.getDate()).toBe(12);
    expect(resFromAfterTo.to.getHours()).toBe(23);
    expect(resFromAfterTo.to.getMilliseconds()).toBe(999);

    // Inverted: to < from clamps from to startOfDay(to)
    const resToBeforeFrom = normalizeExportRange("to", oct5, oct10, oct12);
    expect(resToBeforeFrom.from.getDate()).toBe(5);
    expect(resToBeforeFrom.from.getHours()).toBe(0);
    expect(resToBeforeFrom.from.getMilliseconds()).toBe(0);
    expect(resToBeforeFrom.to.getDate()).toBe(5);
  });

  const makeSampleRange = (): RangeExportData => {
    const day = new Date(2026, 9, 7);
    return {
      fromDate: day,
      toDate: day,
      colorTheme: "glacier",
      isDark: false,
      catImageDataUri: "data:image/png;base64,iVBORw0KGgo=",
      days: [
        {
          date: day,
          dateStr: "Wed, 7 Oct 2026",
          shortDateStr: "7 Oct",
          dayName: "Wed",
          totalUsageMs: 30 * 60_000,
          apps: [{ packageName: "com.example", appName: "Example", usedMs: 30 * 60_000 }],
        },
      ],
    };
  };

  it("deletes temporary Print.printToFileAsync URI after copyAsync succeeds", async () => {
    (Print.printToFileAsync as jest.Mock).mockResolvedValueOnce({
      uri: "file:///mock/print/raw_temp.pdf",
    });

    const out = await ExportService.generateRangePdf(makeSampleRange());
    expect(out).toBe("file:///mock/cache/Screen Time (7 Oct-7 Oct).pdf");
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("file:///mock/print/raw_temp.pdf", {
      idempotent: true,
    });
  });

  it("throws cleanly when FileSystem.cacheDirectory is null", async () => {
    setCacheDir(null);
    await expect(ExportService.generateRangePdf(makeSampleRange())).rejects.toThrow(
      "Temporary cache directory is unavailable."
    );
    expect(Print.printToFileAsync).not.toHaveBeenCalled();
  });

  it("cleans up late-resolving print file when PDF generation times out", async () => {
    jest.useFakeTimers();
    let resolvePrint!: (value: { uri: string }) => void;
    (Print.printToFileAsync as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePrint = resolve;
        })
    );

    const promise = ExportService.generateRangePdf(makeSampleRange());
    const rejection = expect(promise).rejects.toThrow("PDF generation timed out");

    await jest.advanceTimersByTimeAsync(25001);
    await rejection;

    resolvePrint({ uri: "file:///mock/print/late_temp.pdf" });
    await Promise.resolve();
    await Promise.resolve();

    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("file:///mock/print/late_temp.pdf", {
      idempotent: true,
    });
    jest.useRealTimers();
  });
});

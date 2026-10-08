import { Share } from "react-native";
import { TrackedApp, WeeklyStats } from "../types";
import * as Clipboard from "expo-clipboard";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";

export interface LedgerExportData {
  trackedApps: TrackedApp[];
  weeklyUsage: WeeklyStats[];
  streakDays: number;
}

export interface RangeDayApp {
  packageName: string;
  appName: string;
  usedMs: number;
}

export interface RangeDayRecord {
  date: Date;
  dateStr: string; // e.g. "Wed, 7 Oct 2026"
  shortDateStr: string; // e.g. "7 Oct"
  dayName: string; // e.g. "Wed"
  totalUsageMs: number;
  isUnavailable?: boolean;
  apps: RangeDayApp[];
}

export interface RangeExportData {
  fromDate: Date;
  toDate: Date;
  days: RangeDayRecord[];
  accentColor?: string;
}

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export const formatPdfFilename = (fromDate: Date, toDate: Date): string => {
  const fromYear = fromDate.getFullYear();
  const toYear = toDate.getFullYear();
  const crossesYears = fromYear !== toYear;

  const formatPart = (d: Date, showYear: boolean) => {
    const day = d.getDate();
    const month = MONTH_NAMES_SHORT[d.getMonth()];
    return showYear ? `${day} ${month} ${d.getFullYear()}` : `${day} ${month}`;
  };

  const fromStr = formatPart(fromDate, crossesYears);
  const toStr = formatPart(toDate, crossesYears);

  return `Screen Time (${fromStr}-${toStr}).pdf`;
};

export const formatDuration = (ms: number): string => {
  if (ms <= 0) return "0m";
  if (ms < 60000) {
    const seconds = Math.max(1, Math.round(ms / 1000));
    return `${seconds}s`;
  }
  const totalMinutes = Math.round(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${mins.toString().padStart(2, "0")}m`;
  }
  return `${mins}m`;
};

export const generateTextReport = (data: LedgerExportData): string => {
  const now = new Date();
  const dateStr = now.toISOString().replace("T", " ").substring(0, 16);

  const totalWeeklyMs = data.weeklyUsage.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const avgWeeklyMs = Math.round(totalWeeklyMs / Math.max(1, data.weeklyUsage.length));

  const divider = "=".repeat(60);
  const subDivider = "-".repeat(60);

  let content = `${divider}\n`;
  content += `BLACKOUT — FOCUS & USAGE REPORT\n`;
  content += `${divider}\n`;
  content += `Generated : ${dateStr}\n`;
  content += `Privacy   : On-device only (Zero telemetry)\n`;
  content += `${subDivider}\n\n`;

  content += `[ 1. FOCUS OVERVIEW ]\n`;
  content += `${subDivider}\n`;
  content += `Focus Streak        : ${data.streakDays} days\n`;
  content += `7-Day Total Time    : ${(totalWeeklyMs / (1000 * 3600)).toFixed(1)}h\n`;
  content += `7-Day Daily Average : ${(avgWeeklyMs / (1000 * 3600)).toFixed(1)}h\n\n`;

  content += `[ 2. 7-DAY USAGE HISTORY ]\n`;
  content += `${subDivider}\n`;
  content += `Day   Date           Screen Time\n`;
  content += `${subDivider}\n`;
  data.weeklyUsage.forEach((w) => {
    const dayStr = w.day.padEnd(5);
    const date = (w.dateStr || "—").padEnd(14);
    const hours = `${(w.totalUsageMs / (1000 * 3600)).toFixed(1)}h`;
    content += `${dayStr} ${date} ${hours}\n`;
  });
  content += `${subDivider}\n\n`;

  content += `[ 3. MONITORED APPLICATIONS ]\n`;
  content += `${subDivider}\n`;
  if (data.trackedApps.length === 0) {
    content += `No applications currently monitored.\n`;
  } else {
    content += `${"Application".padEnd(22)} ${"Allowance".padEnd(14)} ${"Used Today".padEnd(14)} Status\n`;
    content += `${subDivider}\n`;
    data.trackedApps.forEach((app) => {
      const name = (app.appName.length > 20 ? app.appName.substring(0, 19) + "…" : app.appName).padEnd(22);
      const allowance = formatDuration(app.dailyLimitMs).padEnd(14);
      const used = formatDuration(app.usedTodayMs).padEnd(14);
      const status = app.isLocked ? "Locked" : "Active";
      content += `${name} ${allowance} ${used} ${status}\n`;
    });
  }
  content += `${subDivider}\n\n`;

  content += `${divider}\n`;
  content += `Blackout — Digital Wellbeing & Intentional Screen Limits\n`;
  content += `${divider}\n`;

  return content;
};

const escapeHtml = (text: string): string => {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
};

export const generateRangePdfHtml = (
  data: RangeExportData,
  accentHex: string = "#EDB075"
): string => {
  const now = new Date();
  const generatedDateStr = now.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const rangeStartStr = data.fromDate.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const rangeEndStr = data.toDate.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const totalRecordedMs = data.days.reduce((acc, d) => acc + (d.isUnavailable ? 0 : d.totalUsageMs), 0);
  const availableDays = data.days.filter((d) => !d.isUnavailable);
  const availableDaysCount = availableDays.length;
  const avgDailyMs = availableDaysCount > 0 ? Math.round(totalRecordedMs / availableDaysCount) : 0;

  let peakDay: RangeDayRecord | null = null;
  availableDays.forEach((d) => {
    if (!peakDay || d.totalUsageMs > peakDay.totalUsageMs) {
      peakDay = d;
    }
  });

  // Aggregate apps across all days in the range
  const appMap = new Map<string, { appName: string; usedMs: number }>();
  data.days.forEach((day) => {
    day.apps.forEach((app) => {
      if (app.usedMs > 0) {
        const existing = appMap.get(app.packageName);
        if (existing) {
          existing.usedMs += app.usedMs;
        } else {
          appMap.set(app.packageName, {
            appName: app.appName || app.packageName,
            usedMs: app.usedMs,
          });
        }
      }
    });
  });

  const sortedAggregatedApps = Array.from(appMap.values()).sort((a, b) => b.usedMs - a.usedMs);
  const maxDayMs = Math.max(1, ...data.days.map((d) => d.totalUsageMs));

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Blackout Screen Time Report</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm 14mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background-color: #FFFFFF;
      color: #1F1F1F;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.45;
      font-size: 11px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .container {
      width: 100%;
      max-width: 760px;
      margin: 0 auto;
    }
    .header-box {
      border-bottom: 2px solid #E3E3DE;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .brand-name {
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #1A1A1A;
    }
    .report-badge {
      font-size: 11px;
      font-weight: 600;
      color: #626260;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      background: #F4F4F0;
      padding: 4px 10px;
      border-radius: 6px;
    }
    .meta-row {
      margin-top: 6px;
      font-size: 10px;
      color: #74746F;
      display: flex;
      justify-content: space-between;
    }
    .section-title {
      font-size: 12px;
      font-weight: 700;
      color: #1A1A1A;
      margin-top: 18px;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .metrics-grid {
      display: flex;
      gap: 10px;
      margin-bottom: 16px;
    }
    .metric-box {
      flex: 1;
      border: 1px solid #E3E3DE;
      background: #FBFBFA;
      border-radius: 10px;
      padding: 10px 12px;
      text-align: center;
    }
    .metric-label {
      font-size: 9.5px;
      font-weight: 600;
      color: #626260;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      margin-bottom: 3px;
    }
    .metric-value {
      font-size: 18px;
      font-weight: 700;
      color: #1A1A1A;
    }
    .metric-sub {
      font-size: 9px;
      color: #8C8C88;
      margin-top: 2px;
    }
    .chart-container {
      border: 1px solid #E3E3DE;
      border-radius: 10px;
      padding: 12px;
      background: #FBFBFA;
      margin-bottom: 16px;
    }
    .chart-bars {
      display: flex;
      align-items: flex-end;
      height: 90px;
      gap: 4px;
      padding-top: 10px;
    }
    .chart-bar-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      height: 100%;
      justify-content: flex-end;
    }
    .chart-bar-fill {
      width: 100%;
      max-width: 24px;
      background: ${accentHex};
      border-radius: 4px 4px 0 0;
      min-height: 2px;
    }
    .chart-bar-label {
      font-size: 8px;
      color: #626260;
      margin-top: 4px;
      white-space: nowrap;
    }
    .table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      margin-bottom: 16px;
      border: 1px solid #E3E3DE;
      border-radius: 8px;
      overflow: hidden;
    }
    .table th {
      text-align: left;
      font-size: 9.5px;
      font-weight: 700;
      color: #555552;
      padding: 7px 10px;
      background: #F4F4F0;
      border-bottom: 1px solid #E3E3DE;
    }
    .table td {
      padding: 6.5px 10px;
      border-bottom: 1px solid #EFEFEB;
      vertical-align: middle;
      color: #1A1A1A;
    }
    .table tr:last-child td {
      border-bottom: none;
    }
    .bar-track {
      width: 100px;
      height: 5px;
      background: #EFEFEB;
      border-radius: 3px;
      display: inline-block;
      vertical-align: middle;
      margin-right: 6px;
      overflow: hidden;
    }
    .bar-inner {
      height: 100%;
      background: ${accentHex};
      border-radius: 3px;
    }
    .day-breakdown-card {
      border: 1px solid #E3E3DE;
      border-radius: 8px;
      background: #FBFBFA;
      padding: 8px 12px;
      margin-bottom: 8px;
    }
    .day-breakdown-header {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      font-size: 10.5px;
      color: #1A1A1A;
      margin-bottom: 6px;
      border-bottom: 1px dashed #E3E3DE;
      padding-bottom: 4px;
    }
    .app-pill-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .app-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #FFFFFF;
      border: 1px solid #E3E3DE;
      border-radius: 4px;
      padding: 2px 6px;
      font-size: 9.5px;
    }
    .footer {
      border-top: 1px solid #E3E3DE;
      padding-top: 10px;
      text-align: center;
      font-size: 9.5px;
      color: #74746F;
      margin-top: 18px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header-box">
      <div class="brand-row">
        <div class="brand-left">
          <svg width="24" height="24" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M128 28C73 28 28 73 28 128C28 183 73 228 128 228C150 228 172 221 189 208C126 211 81 177 81 128C81 79 126 45 189 48C172 35 150 28 128 28Z" fill="${accentHex}" />
            <path d="M227 128A62 62 0 1 1 103 128A62 62 0 1 1 227 128Z" fill="${accentHex}" />
          </svg>
          <span class="brand-name">Blackout</span>
        </div>
        <div class="report-badge">Screen Time Report</div>
      </div>
      <div class="meta-row">
        <span>Range: <strong>${escapeHtml(rangeStartStr)} – ${escapeHtml(rangeEndStr)}</strong></span>
        <span>Generated: ${escapeHtml(generatedDateStr)}</span>
      </div>
    </div>

    <!-- Range Summary Metrics -->
    <div class="metrics-grid">
      <div class="metric-box">
        <div class="metric-label">Total Screen Time</div>
        <div class="metric-value">${formatDuration(totalRecordedMs)}</div>
        <div class="metric-sub">${data.days.length} days selected</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Daily Average</div>
        <div class="metric-value">${formatDuration(avgDailyMs)}</div>
        <div class="metric-sub">${availableDaysCount} recorded days</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Peak Usage Day</div>
        <div class="metric-value">${peakDay ? formatDuration((peakDay as RangeDayRecord).totalUsageMs) : "0m"}</div>
        <div class="metric-sub">${peakDay ? escapeHtml((peakDay as RangeDayRecord).shortDateStr) : "—"}</div>
      </div>
    </div>

    <!-- Daily Usage Activity Chart -->
    <div class="section-title">
      <span>Daily Activity Trend</span>
      <span style="font-size: 9.5px; font-weight: 500; color: #626260;">Max: ${formatDuration(maxDayMs)}</span>
    </div>
    <div class="chart-container">
      <div class="chart-bars">
        ${data.days
          .map((d) => {
            const heightPct = maxDayMs > 0 ? Math.min(100, Math.max(3, Math.round((d.totalUsageMs / maxDayMs) * 100))) : 3;
            return `
          <div class="chart-bar-col">
            <div class="chart-bar-fill" style="height: ${heightPct}%; ${d.isUnavailable ? "background: #E3E3DE;" : ""}"></div>
            <span class="chart-bar-label">${escapeHtml(d.shortDateStr)}</span>
          </div>
        `;
          })
          .join("")}
      </div>
    </div>

    <!-- Daily Totals Summary Table -->
    <div class="section-title">Daily Summary</div>
    <table class="table">
      <thead>
        <tr>
          <th style="width: 25%;">Date</th>
          <th style="width: 20%;">Screen Time</th>
          <th>Top Applications</th>
        </tr>
      </thead>
      <tbody>
        ${data.days
          .map((d) => {
            const topAppsStr = d.apps.length > 0
              ? d.apps
                  .slice(0, 3)
                  .map((a) => `${escapeHtml(a.appName)} (${formatDuration(a.usedMs)})`)
                  .join(", ")
              : d.isUnavailable
              ? "History unavailable"
              : "No foreground app usage";
            return `
          <tr>
            <td style="font-weight: 600;">${escapeHtml(d.dateStr)}</td>
            <td style="font-weight: 700; color: #1A1A1A;">${d.isUnavailable ? "—" : formatDuration(d.totalUsageMs)}</td>
            <td style="color: #555552;">${topAppsStr}</td>
          </tr>
        `;
          })
          .join("")}
      </tbody>
    </table>

    <!-- Complete Aggregated App Breakdown -->
    <div class="section-title">Complete Application Breakdown</div>
    <table class="table">
      <thead>
        <tr>
          <th style="width: 8%;">#</th>
          <th style="width: 42%;">Application</th>
          <th style="width: 25%;">Total Screen Time</th>
          <th style="width: 25%;">Share of Total</th>
        </tr>
      </thead>
      <tbody>
        ${
          sortedAggregatedApps.length === 0
            ? `<tr><td colspan="4" style="text-align: center; color: #74746F; padding: 14px;">No application usage recorded in this date range.</td></tr>`
            : sortedAggregatedApps
                .map((app, idx) => {
                  const sharePct = totalRecordedMs > 0 ? ((app.usedMs / totalRecordedMs) * 100).toFixed(1) : "0.0";
                  return `
            <tr>
              <td style="color: #74746F;">${idx + 1}</td>
              <td style="font-weight: 600;">${escapeHtml(app.appName)}</td>
              <td style="font-weight: 700;">${formatDuration(app.usedMs)}</td>
              <td>
                <div class="bar-track">
                  <div class="bar-inner" style="width: ${Math.min(100, parseFloat(sharePct))}%;"></div>
                </div>
                <span>${sharePct}%</span>
              </td>
            </tr>
          `;
                })
                .join("")
        }
      </tbody>
    </table>

    <!-- Per-Day Application Usage -->
    <div class="section-title">Per-Day Application Details</div>
    ${data.days
      .map((d) => {
        if (d.apps.length === 0) {
          return `
        <div class="day-breakdown-card">
          <div class="day-breakdown-header">
            <span>${escapeHtml(d.dateStr)}</span>
            <span>${d.isUnavailable ? "History unavailable" : "0m"}</span>
          </div>
          <span style="color: #74746F; font-size: 9.5px;">No applications recorded.</span>
        </div>
      `;
        }
        return `
      <div class="day-breakdown-card">
        <div class="day-breakdown-header">
          <span>${escapeHtml(d.dateStr)}</span>
          <span style="color: #1A1A1A;">${formatDuration(d.totalUsageMs)}</span>
        </div>
        <div class="app-pill-list">
          ${d.apps
            .map(
              (a) => `
            <div class="app-pill">
              <span style="font-weight: 600;">${escapeHtml(a.appName)}</span>
              <span style="color: #626260;">${formatDuration(a.usedMs)}</span>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `;
      })
      .join("")}

    <div class="footer">
      Blackout • Digital Wellbeing & Intentional Screen Limits • Generated Locally
    </div>
  </div>
</body>
</html>
  `.trim();
};

export const ExportService = {
  /**
   * Copies formatted text discipline report directly to clipboard.
   */
  async copyLedgerToClipboard(data: LedgerExportData): Promise<boolean> {
    try {
      const text = generateTextReport(data);
      await Clipboard.setStringAsync(text);
      return true;
    } catch (e) {
      console.error("ExportService.copyLedgerToClipboard error", e);
      return false;
    }
  },

  /**
   * Generates a date-range PDF and saves with exact filename in cache.
   */
  async generateRangePdf(data: RangeExportData, accentHex: string = "#EDB075"): Promise<string> {
    const filename = formatPdfFilename(data.fromDate, data.toDate);
    const html = generateRangePdfHtml(data, accentHex);
    const { uri } = await Print.printToFileAsync({ html });

    // Ensure target has exact filename required by spec: Screen Time (DATE_FROM-DATE_TO).pdf
    const targetUri = `${FileSystem.cacheDirectory}${filename}`;
    try {
      const fileInfo = await FileSystem.getInfoAsync(targetUri);
      if (fileInfo.exists) {
        await FileSystem.deleteAsync(targetUri, { idempotent: true });
      }
      await FileSystem.copyAsync({ from: uri, to: targetUri });
      return targetUri;
    } catch (err) {
      console.warn("Failed to copy with exact filename, falling back to temp URI", err);
      return uri;
    }
  },

  /**
   * Generates and shares a complete date-range PDF report.
   */
  async shareRangePdf(data: RangeExportData, accentHex: string = "#EDB075"): Promise<boolean> {
    try {
      const filename = formatPdfFilename(data.fromDate, data.toDate);
      const targetUri = await this.generateRangePdf(data, accentHex);
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(targetUri, {
          mimeType: "application/pdf",
          dialogTitle: filename,
          UTI: ".pdf",
        });
        return true;
      }
      return false;
    } catch (e) {
      console.error("ExportService.shareRangePdf error", e);
      return false;
    }
  },

  /**
   * Legacy method for weekly ledger share
   */
  async shareLedgerAsPdf(
    data: LedgerExportData,
    _theme?: "light" | "dark",
    accentHex?: string
  ): Promise<boolean> {
    try {
      const fromDate = new Date();
      fromDate.setDate(fromDate.getDate() - 6);
      const toDate = new Date();

      const days: RangeDayRecord[] = data.weeklyUsage.map((w, idx) => {
        const d = new Date();
        d.setDate(d.getDate() - (6 - idx));
        return {
          date: d,
          dateStr: `${w.day}, ${w.dateStr}`,
          shortDateStr: w.dateStr,
          dayName: w.day,
          totalUsageMs: w.totalUsageMs,
          apps: data.trackedApps.map((a) => ({
            packageName: a.packageName,
            appName: a.appName,
            usedMs: a.usedTodayMs,
          })),
        };
      });

      return await this.shareRangePdf(
        {
          fromDate,
          toDate,
          days,
          accentColor: accentHex,
        },
        accentHex
      );
    } catch (e) {
      console.error("ExportService.shareLedgerAsPdf error", e);
      return false;
    }
  },

  /**
   * Generates a clean, formatted text report and launches native Share sheet.
   */
  async shareLedger(data: LedgerExportData): Promise<boolean> {
    try {
      const content = generateTextReport(data);
      const result = await Share.share(
        {
          title: "Blackout Focus Report",
          message: content,
        },
        {
          dialogTitle: "Export Blackout Report",
        }
      );

      return result.action === Share.sharedAction;
    } catch (e) {
      console.error("ExportService.shareLedger error", e);
      return false;
    }
  },
};

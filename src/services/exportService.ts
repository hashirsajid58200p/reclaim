import { Share } from "react-native";
import { TrackedApp, WeeklyStats } from "../types";
import { getEffectiveDailyLimitMs } from "./storage";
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

  const lines: string[] = [];
  lines.push("Blackout — Screen time report");
  lines.push(`Generated ${dateStr}`);
  lines.push("");
  lines.push("Summary");
  lines.push(`Focus streak: ${data.streakDays} days`);
  lines.push(`7-day total: ${(totalWeeklyMs / (1000 * 3600)).toFixed(1)}h`);
  lines.push(`Daily average: ${(avgWeeklyMs / (1000 * 3600)).toFixed(1)}h`);
  lines.push("");
  lines.push("Last 7 days");
  data.weeklyUsage.forEach((w) => {
    const dayStr = w.day.padEnd(5);
    const date = (w.dateStr || "—").padEnd(14);
    const hours = `${(w.totalUsageMs / (1000 * 3600)).toFixed(1)}h`;
    lines.push(`${dayStr} ${date} ${hours}`);
  });
  lines.push("");
  lines.push("App limits");
  if (data.trackedApps.length === 0) {
    lines.push("No apps limited.");
  } else {
    data.trackedApps.forEach((app) => {
      const allowance = formatDuration(getEffectiveDailyLimitMs(app.dailyLimitMs, app.weekendLimitMs));
      const used = formatDuration(app.usedTodayMs);
      const status = app.isLocked ? "Locked" : "Active";
      lines.push(`${app.appName}: ${used} / ${allowance} (${status})`);
    });
  }

  return lines.join("\n");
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
      margin: 16mm 16mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background-color: #FFFFFF;
      color: #181715;
      font-family: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.5;
      font-size: 11px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .mono {
      font-family: "Space Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
    .container {
      width: 100%;
      max-width: 720px;
      margin: 0 auto;
    }
    .masthead {
      background-color: #FAF9F5;
      border-bottom: 1px solid #E6E3DA;
      padding: 16px 18px 14px;
      margin-bottom: 20px;
    }
    .brand-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 9px;
    }
    .brand-name {
      font-size: 19px;
      font-weight: 600;
      letter-spacing: -0.025em;
      color: #181715;
    }
    .report-subtitle {
      font-size: 11px;
      font-weight: 500;
      color: #5F5D57;
    }
    .meta-row {
      margin-top: 6px;
      font-size: 10.5px;
      color: #838079;
    }
    .metrics-strip {
      display: flex;
      background-color: #FAF9F5;
      border-top: 1px solid #E6E3DA;
      border-bottom: 1px solid #E6E3DA;
      margin-bottom: 22px;
    }
    .metric-cell {
      flex: 1;
      padding: 12px 14px;
      text-align: left;
    }
    .metric-cell + .metric-cell {
      border-left: 1px solid #E6E3DA;
    }
    .metric-label {
      font-size: 10px;
      font-weight: 500;
      color: #5F5D57;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 18px;
      font-weight: 600;
      letter-spacing: -0.02em;
      color: #181715;
      font-family: "Space Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
    .metric-sub {
      font-size: 9.5px;
      color: #838079;
      margin-top: 2px;
    }
    .section-header {
      font-size: 12px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: #181715;
      padding-bottom: 6px;
      margin-top: 20px;
      margin-bottom: 10px;
      border-bottom: 1px solid #E6E3DA;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
    }
    .section-note {
      font-size: 9.5px;
      font-weight: 400;
      color: #838079;
      font-family: "Space Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
    .chart-area {
      padding: 8px 2px 4px;
      margin-bottom: 18px;
      border-bottom: 1px solid #E6E3DA;
    }
    .chart-bars {
      display: flex;
      align-items: flex-end;
      height: 84px;
      gap: 5px;
      padding-top: 8px;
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
      max-width: 22px;
      background: ${accentHex};
      border-radius: 3px 3px 0 0;
      min-height: 2px;
    }
    .chart-bar-label {
      font-size: 8.5px;
      color: #838079;
      margin-top: 5px;
      margin-bottom: 4px;
      white-space: nowrap;
    }
    .table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      margin-bottom: 18px;
    }
    .table th {
      text-align: left;
      font-size: 9.5px;
      font-weight: 500;
      color: #838079;
      padding: 5px 8px 6px 0;
      border-bottom: 1px solid #E6E3DA;
    }
    .table td {
      padding: 6.5px 8px 6.5px 0;
      border-bottom: 1px solid #F2F0E9;
      vertical-align: middle;
      color: #181715;
    }
    .table tr:last-child td {
      border-bottom: none;
    }
    .num-cell {
      font-family: "Space Mono", "SF Mono", ui-monospace, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
    .bar-track {
      width: 88px;
      height: 4px;
      background: #F2F0E9;
      border-radius: 2px;
      display: inline-block;
      vertical-align: middle;
      margin-right: 7px;
      overflow: hidden;
    }
    .bar-inner {
      height: 100%;
      background: ${accentHex};
      border-radius: 2px;
    }
    .footer {
      border-top: 1px solid #E6E3DA;
      padding-top: 10px;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #838079;
      margin-top: 20px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="masthead">
      <div class="brand-row">
        <div class="brand-left">
          <svg width="20" height="20" viewBox="0 0 256 256" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M128 28C73 28 28 73 28 128C28 183 73 228 128 228C150 228 172 221 189 208C126 211 81 177 81 128C81 79 126 45 189 48C172 35 150 28 128 28Z" fill="${accentHex}" />
            <path d="M227 128A62 62 0 1 1 103 128A62 62 0 1 1 227 128Z" fill="${accentHex}" />
          </svg>
          <span class="brand-name">Blackout</span>
        </div>
        <span class="report-subtitle">Screen time report</span>
      </div>
      <div class="meta-row">
        <span>${escapeHtml(rangeStartStr)} – ${escapeHtml(rangeEndStr)}</span>
      </div>
    </div>

    <div class="metrics-strip">
      <div class="metric-cell">
        <div class="metric-label">Total</div>
        <div class="metric-value">${formatDuration(totalRecordedMs)}</div>
        <div class="metric-sub">${data.days.length} ${data.days.length === 1 ? "day" : "days"}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Daily avg</div>
        <div class="metric-value">${formatDuration(avgDailyMs)}</div>
        <div class="metric-sub">${availableDaysCount} recorded ${availableDaysCount === 1 ? "day" : "days"}</div>
      </div>
      <div class="metric-cell">
        <div class="metric-label">Peak day</div>
        <div class="metric-value">${peakDay ? formatDuration((peakDay as RangeDayRecord).totalUsageMs) : "0m"}</div>
        <div class="metric-sub">${peakDay ? escapeHtml((peakDay as RangeDayRecord).shortDateStr) : "—"}</div>
      </div>
    </div>

    <div class="section-header">
      <span>Daily trend</span>
      <span class="section-note">Max ${formatDuration(maxDayMs)}</span>
    </div>
    <div class="chart-area">
      <div class="chart-bars">
        ${data.days
          .map((d) => {
            const heightPct = maxDayMs > 0 ? Math.min(100, Math.max(3, Math.round((d.totalUsageMs / maxDayMs) * 100))) : 3;
            return `
          <div class="chart-bar-col">
            <div class="chart-bar-fill" style="height: ${heightPct}%; ${d.isUnavailable ? "background: #E6E3DA;" : ""}"></div>
            <span class="chart-bar-label">${escapeHtml(d.shortDateStr)}</span>
          </div>
        `;
          })
          .join("")}
      </div>
    </div>

    <div class="section-header">
      <span>Top apps</span>
      <span class="section-note">${sortedAggregatedApps.length} ${sortedAggregatedApps.length === 1 ? "app" : "apps"}</span>
    </div>
    <table class="table">
      <thead>
        <tr>
          <th style="width: 7%;">#</th>
          <th style="width: 43%;">App</th>
          <th style="width: 22%;">Total time</th>
          <th style="width: 28%;">Share</th>
        </tr>
      </thead>
      <tbody>
        ${
          sortedAggregatedApps.length === 0
            ? `<tr><td colspan="4" style="text-align: center; color: #838079; padding: 14px 0;">No app usage recorded in this range.</td></tr>`
            : sortedAggregatedApps
                .map((app, idx) => {
                  const sharePct = totalRecordedMs > 0 ? ((app.usedMs / totalRecordedMs) * 100).toFixed(1) : "0.0";
                  return `
            <tr>
              <td class="num-cell" style="color: #838079;">${idx + 1}</td>
              <td style="font-weight: 500;">${escapeHtml(app.appName)}</td>
              <td class="num-cell" style="font-weight: 600;">${formatDuration(app.usedMs)}</td>
              <td class="num-cell" style="color: #5F5D57;">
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

    <div class="section-header">
      <span>Daily log</span>
      <span class="section-note">${data.days.length} ${data.days.length === 1 ? "day" : "days"}</span>
    </div>
    <table class="table">
      <thead>
        <tr>
          <th style="width: 26%;">Date</th>
          <th style="width: 18%;">Total</th>
          <th>Top apps</th>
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
              : "No usage recorded";
            return `
          <tr>
            <td style="font-weight: 500;">${escapeHtml(d.dateStr)}</td>
            <td class="num-cell" style="font-weight: 600; color: #181715;">${d.isUnavailable ? "—" : formatDuration(d.totalUsageMs)}</td>
            <td style="color: #5F5D57;">${topAppsStr}</td>
          </tr>
        `;
          })
          .join("")}
      </tbody>
    </table>

    <div class="footer">
      <span>Generated on-device · ${escapeHtml(generatedDateStr)}</span>
      <span>Blackout</span>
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
      throw new Error("The activity report could not be saved with its filename. Please retry.");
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
      throw e;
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

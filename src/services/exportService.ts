import { Share } from "react-native";
import { TrackedApp, WeeklyStats } from "../types";
import * as Clipboard from "expo-clipboard";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

export interface LedgerExportData {
  trackedApps: TrackedApp[];
  weeklyUsage: WeeklyStats[];
  streakDays: number;
}

const formatMs = (ms: number): string => {
  const totalMinutes = Math.round(ms / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minsRem = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${minsRem}m`;
  }
  return `${minsRem}m`;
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
      const allowance = formatMs(app.dailyLimitMs).padEnd(14);
      const used = formatMs(app.usedTodayMs).padEnd(14);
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

const generatePdfHtml = (data: LedgerExportData, _isDark?: boolean): string => {
  const now = new Date();
  const dateStr = now.toLocaleDateString("en-US", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const totalWeeklyMs = data.weeklyUsage.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const avgWeeklyMs = Math.round(totalWeeklyMs / Math.max(1, data.weeklyUsage.length));
  const maxWeeklyMs = Math.max(1, ...data.weeklyUsage.map((w) => w.totalUsageMs));

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Blackout Focus Report</title>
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
      color: #1A2029;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.5;
      font-size: 12px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .monospace {
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, Courier, monospace;
    }
    .container {
      width: 100%;
      max-width: 760px;
      margin: 0 auto;
    }
    .header-box {
      border-bottom: 1px solid #DFE5ED;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #1A2029;
    }
    .report-badge {
      font-size: 11px;
      font-weight: 600;
      color: #385D86;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .meta-row {
      margin-top: 6px;
      font-size: 10px;
      color: #5E6F84;
    }
    .section-title {
      font-size: 11px;
      font-weight: 600;
      color: #1A2029;
      margin-bottom: 8px;
    }
    .metrics-grid {
      display: flex;
      gap: 12px;
      margin-bottom: 22px;
    }
    .metric-box {
      flex: 1;
      border: 1px solid #DFE5ED;
      background: #F5F7FA;
      border-radius: 12px;
      padding: 12px 14px;
      text-align: center;
    }
    .metric-label {
      font-size: 10px;
      font-weight: 500;
      color: #5E6F84;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 20px;
      font-weight: 700;
      color: #1A2029;
    }
    .table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      margin-bottom: 22px;
      border: 1px solid #DFE5ED;
      border-radius: 12px;
      overflow: hidden;
    }
    .table th {
      text-align: left;
      font-size: 10px;
      font-weight: 600;
      color: #5E6F84;
      padding: 9px 12px;
      background: #F5F7FA;
      border-bottom: 1px solid #DFE5ED;
    }
    .table td {
      padding: 9px 12px;
      border-bottom: 1px solid #EEF2F6;
      vertical-align: middle;
      color: #1A2029;
    }
    .table tr:last-child td {
      border-bottom: none;
    }
    .bar-container {
      width: 120px;
      height: 6px;
      background: #EEF2F6;
      border-radius: 3px;
      display: inline-block;
      vertical-align: middle;
      margin-right: 8px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      background: #385D86;
      border-radius: 3px;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      font-size: 10px;
      font-weight: 500;
      border-radius: 4px;
      border: 1px solid;
    }
    .badge-locked {
      background: #FDF2F3;
      color: #99222E;
      border-color: #F0A6AF;
    }
    .badge-active {
      background: #E6EDF5;
      color: #2B4A6F;
      border-color: #A3BFE1;
    }
    .footer {
      border-top: 1px solid #DFE5ED;
      padding-top: 14px;
      text-align: center;
      font-size: 10px;
      color: #5E6F84;
      margin-top: 24px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header-box">
      <div class="header-row">
        <div class="brand-title">Blackout</div>
        <div class="report-badge">Weekly Focus Report</div>
      </div>
      <div class="meta-row">
        Generated on ${dateStr} • Zero Telemetry Offline Engine
      </div>
    </div>

    <!-- Metrics Summary -->
    <div class="metrics-grid">
      <div class="metric-box">
        <div class="metric-label">Focus Streak</div>
        <div class="metric-value">${data.streakDays} days</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">7-Day Total Screen Time</div>
        <div class="metric-value">${(totalWeeklyMs / (1000 * 3600)).toFixed(1)}h</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Daily Average Screen Time</div>
        <div class="metric-value">${(avgWeeklyMs / (1000 * 3600)).toFixed(1)}h</div>
      </div>
    </div>

    <!-- 7-Day Activity Table -->
    <div class="section-title">7-Day Activity Summary</div>
    <table class="table">
      <thead>
        <tr>
          <th>Day</th>
          <th>Date</th>
          <th>Screen Time</th>
          <th>Distribution</th>
        </tr>
      </thead>
      <tbody>
        ${data.weeklyUsage
          .map((w) => {
            const hours = (w.totalUsageMs / (1000 * 3600)).toFixed(1);
            const percent = Math.min(100, Math.round((w.totalUsageMs / maxWeeklyMs) * 100));
            return `
          <tr>
            <td style="font-weight: 600;">${w.day}</td>
            <td style="color: #5E6F84;">${w.dateStr}</td>
            <td style="font-weight: 600;">${hours}h</td>
            <td>
              <div class="bar-container">
                <div class="bar-fill" style="width: ${percent}%;"></div>
              </div>
              <span style="font-size: 10px; color: #5E6F84;">${percent}%</span>
            </td>
          </tr>
        `;
          })
          .join("")}
      </tbody>
    </table>

    <!-- Monitored Apps -->
    <div class="section-title">Tracked Applications & Allowances</div>
    <table class="table">
      <thead>
        <tr>
          <th>Application</th>
          <th>Daily Allowance</th>
          <th>Used Today</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${
          data.trackedApps.length === 0
            ? `<tr><td colspan="4" style="text-align: center; color: #5E6F84; padding: 18px;">No applications tracked under daily limits today</td></tr>`
            : data.trackedApps
                .map((app) => {
                  const statusClass = app.isLocked ? "badge-locked" : "badge-active";
                  const statusLabel = app.isLocked ? "Locked" : "Active";
                  return `
            <tr>
              <td style="font-weight: 600; color: #1A2029;">${app.appName}</td>
              <td>${formatMs(app.dailyLimitMs)}</td>
              <td>${formatMs(app.usedTodayMs)}</td>
              <td><span class="badge ${statusClass}">${statusLabel}</span></td>
            </tr>
          `;
                })
                .join("")
        }
      </tbody>
    </table>

    <div class="footer">
      Blackout • Digital Wellbeing & Intentional Screen Limits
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
   * Generates a beautifully styled theme-matching PDF and invokes native Share sheet.
   */
  async shareLedgerAsPdf(data: LedgerExportData, theme: "light" | "dark"): Promise<boolean> {
    try {
      const isDark = theme === "dark";
      const html = generatePdfHtml(data, isDark);
      const { uri } = await Print.printToFileAsync({ html });

      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: "Blackout Focus Report",
          UTI: ".pdf",
        });
        return true;
      } else {
        // Fallback to text share
        return await this.shareLedger(data);
      }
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


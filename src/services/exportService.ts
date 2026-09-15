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

  const divider = "=".repeat(64);
  const subDivider = "-".repeat(64);

  let content = `${divider}\n`;
  content += `TIME CELL // DISCIPLINE LEDGER & USAGE REPORT\n`;
  content += `${divider}\n`;
  content += `Generated : ${dateStr}\n`;
  content += `Engine    : Monolithic Offline Instrument (Zero Telemetry)\n`;
  content += `${subDivider}\n\n`;

  content += `[ 1. FOCUS DISCIPLINE METRICS ]\n`;
  content += `${subDivider}\n`;
  content += `Focus Streak        : ${data.streakDays} DAYS UNBROKEN\n`;
  content += `7-Day Total Time    : ${(totalWeeklyMs / (1000 * 3600)).toFixed(1)}h\n`;
  content += `7-Day Daily Average : ${(avgWeeklyMs / (1000 * 3600)).toFixed(1)}h\n\n`;

  content += `[ 2. 7-DAY ACTIVITY HISTORY ]\n`;
  content += `${subDivider}\n`;
  content += `DAY   DATE          SCREEN TIME\n`;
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
    content += `No applications currently monitored under daily allowance.\n`;
  } else {
    content += `${"APPLICATION".padEnd(22)} ${"ALLOWANCE".padEnd(14)} ${"USED TODAY".padEnd(14)} STATUS\n`;
    content += `${subDivider}\n`;
    data.trackedApps.forEach((app) => {
      const name = (app.appName.length > 20 ? app.appName.substring(0, 19) + "…" : app.appName).padEnd(22);
      const allowance = formatMs(app.dailyLimitMs).padEnd(14);
      const used = formatMs(app.usedTodayMs).padEnd(14);
      const status = app.isLocked ? "LOCKED" : "ACTIVE";
      content += `${name} ${allowance} ${used} ${status}\n`;
    });
  }
  content += `${subDivider}\n\n`;

  content += `${divider}\n`;
  content += `Time Cell — Analog-Calm Digital Wellbeing & Intentional Restraint\n`;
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
  <title>Time Cell Focus Report</title>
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
      color: #1A1A1A;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      line-height: 1.45;
      font-size: 12px;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .monospace {
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, Courier, monospace;
    }
    .serif {
      font-family: Georgia, "Times New Roman", Times, serif;
    }
    .container {
      width: 100%;
      max-width: 760px;
      margin: 0 auto;
    }
    .header-box {
      border-bottom: 2px solid #1A1A1A;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
    }
    .brand-title {
      font-size: 26px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: #1A1A1A;
    }
    .report-badge {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      font-weight: 600;
      color: #C1752F;
    }
    .meta-row {
      margin-top: 6px;
      font-size: 10px;
      color: #666666;
      letter-spacing: 0.04em;
    }
    .section-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: #555555;
      margin-bottom: 8px;
    }
    .metrics-grid {
      display: flex;
      gap: 12px;
      margin-bottom: 22px;
    }
    .metric-box {
      flex: 1;
      border: 1px solid #D5D3CC;
      background: #FAFAF8;
      padding: 12px 14px;
      text-align: center;
    }
    .metric-label {
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #666666;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 20px;
      font-weight: 700;
      color: #1A1A1A;
    }
    .table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      margin-bottom: 22px;
      border: 1px solid #D5D3CC;
    }
    .table th {
      text-align: left;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #555555;
      padding: 8px 10px;
      background: #F2F0EA;
      border-bottom: 1px solid #D5D3CC;
    }
    .table td {
      padding: 8px 10px;
      border-bottom: 1px solid #E5E3DC;
      vertical-align: middle;
    }
    .table tr:last-child td {
      border-bottom: none;
    }
    .bar-container {
      width: 120px;
      height: 7px;
      background: #E8E6DF;
      display: inline-block;
      vertical-align: middle;
      margin-right: 8px;
    }
    .bar-fill {
      height: 100%;
      background: #C1752F;
    }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      font-size: 9px;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      border: 1px solid;
    }
    .badge-locked {
      background: #FDF3F2;
      color: #93332B;
      border-color: #DDAAA5;
    }
    .badge-active {
      background: #F2F7F4;
      color: #2E6B4E;
      border-color: #A8D1BE;
    }
    .footer {
      border-top: 1px solid #D5D3CC;
      padding-top: 12px;
      text-align: center;
      font-size: 9px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #777777;
      margin-top: 24px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header-box">
      <div class="header-row">
        <div class="brand-title serif">Time Cell</div>
        <div class="report-badge monospace">Weekly Focus Report</div>
      </div>
      <div class="meta-row monospace">
        Generated on ${dateStr} • Zero Telemetry Offline Engine
      </div>
    </div>

    <!-- Metrics Summary -->
    <div class="metrics-grid monospace">
      <div class="metric-box">
        <div class="metric-label">Discipline Streak</div>
        <div class="metric-value">${data.streakDays} DAYS</div>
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
    <div class="section-title monospace">7-Day Activity Summary</div>
    <table class="table monospace">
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
            <td style="color: #666666;">${w.dateStr}</td>
            <td style="font-weight: 600;">${hours}h</td>
            <td>
              <div class="bar-container">
                <div class="bar-fill" style="width: ${percent}%;"></div>
              </div>
              <span style="font-size: 9px; color: #666666;">${percent}%</span>
            </td>
          </tr>
        `;
          })
          .join("")}
      </tbody>
    </table>

    <!-- Monitored Apps -->
    <div class="section-title monospace">Tracked Applications & Allowances</div>
    <table class="table monospace">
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
            ? `<tr><td colspan="4" style="text-align: center; color: #777777; padding: 18px;">No applications tracked under daily limits today</td></tr>`
            : data.trackedApps
                .map((app) => {
                  const statusClass = app.isLocked ? "badge-locked" : "badge-active";
                  const statusLabel = app.isLocked ? "Locked" : "Active";
                  return `
            <tr>
              <td style="font-weight: 600; color: #1A1A1A;">${app.appName}</td>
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

    <div class="footer monospace">
      TIME CELL • ANALOG-INSPIRED DIGITAL WELLBEING • IMMUTABLE LIMIT ENFORCEMENT
    </div>
  </div>
</body>
</html>
  `.trim();
};

export const ExportService = {
  /**
   * Copies formatted text discipline ledger directly to clipboard.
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
          dialogTitle: "Time Cell Discipline Ledger",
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
   * Generates a clean, physical-ledger style formatted text report and launches native Share sheet.
   */
  async shareLedger(data: LedgerExportData): Promise<boolean> {
    try {
      const content = generateTextReport(data);
      const result = await Share.share(
        {
          title: "Time Cell Discipline Ledger",
          message: content,
        },
        {
          dialogTitle: "EXPORT TIME CELL LEDGER",
        }
      );

      return result.action === Share.sharedAction;
    } catch (e) {
      console.error("ExportService.shareLedger error", e);
      return false;
    }
  },
};


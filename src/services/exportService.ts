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
  const minutes = Math.floor(ms / (1000 * 60));
  const hours = Math.floor(minutes / 60);
  const minsRem = minutes % 60;
  if (hours > 0) {
    return `${hours}h ${minsRem}m`;
  }
  return `${minsRem}m`;
};

const generateTextReport = (data: LedgerExportData): string => {
  const now = new Date();
  const dateStr = now.toISOString().replace("T", " ").substring(0, 16);

  const totalWeeklyMs = data.weeklyUsage.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const avgWeeklyMs = Math.round(totalWeeklyMs / Math.max(1, data.weeklyUsage.length));

  let content = `TIME CELL LEDGER INSTRUMENT // DISCIPLINE RECORD\n`;
  content += `Generated: ${dateStr}\n`;
  content += `Environment: Monolith Offline Engine (Zero Telemetry)\n`;
  content += `====================================================\n\n`;

  content += `[ 1. FOCUS DISCIPLINE METRICS ]\n`;
  content += `Current Discipline Streak: ${data.streakDays} DAYS UNBROKEN\n`;
  content += `7-Day Total Screen Time: ${(totalWeeklyMs / (1000 * 3600)).toFixed(1)}h\n`;
  content += `7-Day Daily Average: ${(avgWeeklyMs / (1000 * 3600)).toFixed(1)}h\n\n`;

  content += `[ 2. 7-DAY USAGE LOG ]\n`;
  data.weeklyUsage.forEach((w) => {
    const hours = (w.totalUsageMs / (1000 * 3600)).toFixed(1);
    content += `• ${w.day.padEnd(4)} (${w.dateStr}): ${hours}h\n`;
  });
  content += `\n`;

  content += `[ 3. ACTIVE MONITORED APPLICATIONS ]\n`;
  if (data.trackedApps.length === 0) {
    content += `• No applications currently tracked under daily limits.\n`;
  } else {
    data.trackedApps.forEach((app) => {
      const status = app.isLocked ? "LOCKED // SEALED" : "ACTIVE // RUNNING";
      content += `• ${app.appName.toUpperCase()}\n`;
      content += `  Allowance: ${formatMs(app.dailyLimitMs)} | Used Today: ${formatMs(app.usedTodayMs)} [${status}]\n`;
    });
  }

  content += `\n====================================================\n`;
  content += `Time Cell: Analog-inspired digital wellbeing.\n`;

  return content;
};

const generatePdfHtml = (data: LedgerExportData, isDark: boolean): string => {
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

  // Color tokens based on active theme
  const colors = isDark
    ? {
        bg: "#121110",
        surface: "#1E1B18",
        cardBg: "#171513",
        text: "#EDEAE2",
        textMuted: "#948D80",
        hairline: "#332E27",
        amber: "#E0973F",
        lockedRed: "#B5453A",
        barBg: "#3A352F",
        barFill: "#E0973F",
      }
    : {
        bg: "#F6F4EF",
        surface: "#FFFFFF",
        cardBg: "#FDFCFB",
        text: "#1B1A17",
        textMuted: "#726C60",
        hairline: "#DAD6CC",
        amber: "#C1752F",
        lockedRed: "#93332B",
        barBg: "#E8E4DA",
        barFill: "#C1752F",
      };

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Time Cell Discipline Ledger</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 18mm 16mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      background-color: ${colors.bg};
      color: ${colors.text};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      line-height: 1.45;
      padding: 0;
      font-size: 13px;
    }
    .monospace {
      font-family: "Courier New", Courier, monospace;
      letter-spacing: 0.05em;
    }
    .serif {
      font-family: Georgia, "Times New Roman", Times, serif;
    }
    .container {
      width: 100%;
      max-width: 800px;
      margin: 0 auto;
    }
    .header-box {
      border: 1.5px solid ${colors.hairline};
      padding: 18px 20px;
      background: ${colors.surface};
      margin-bottom: 22px;
    }
    .brand-title {
      font-size: 24px;
      font-weight: 500;
      letter-spacing: -0.02em;
      color: ${colors.text};
      margin-bottom: 4px;
    }
    .brand-subtitle {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: ${colors.amber};
      margin-bottom: 12px;
    }
    .meta-grid {
      display: flex;
      justify-content: space-between;
      border-top: 1px solid ${colors.hairline};
      padding-top: 10px;
      font-size: 11px;
      color: ${colors.textMuted};
    }
    .section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.12em;
      color: ${colors.textMuted};
      margin-bottom: 8px;
      padding-left: 2px;
    }
    .card {
      border: 1px solid ${colors.hairline};
      background: ${colors.surface};
      padding: 16px;
      margin-bottom: 22px;
    }
    .metrics-grid {
      display: flex;
      gap: 12px;
      margin-bottom: 22px;
    }
    .metric-box {
      flex: 1;
      border: 1px solid ${colors.hairline};
      background: ${colors.surface};
      padding: 14px 16px;
      text-align: center;
    }
    .metric-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: ${colors.textMuted};
      margin-bottom: 6px;
    }
    .metric-value {
      font-size: 22px;
      font-weight: 700;
      color: ${colors.text};
    }
    .table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    .table th {
      text-align: left;
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: ${colors.textMuted};
      padding: 8px 10px;
      border-bottom: 1.5px solid ${colors.hairline};
    }
    .table td {
      padding: 10px;
      border-bottom: 1px solid ${colors.hairline};
      vertical-align: middle;
    }
    .bar-container {
      width: 140px;
      height: 8px;
      background: ${colors.barBg};
      display: inline-block;
      vertical-align: middle;
      margin-right: 8px;
    }
    .bar-fill {
      height: 100%;
      background: ${colors.barFill};
    }
    .badge {
      display: inline-block;
      padding: 3px 8px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      border: 1px solid;
    }
    .badge-locked {
      background: ${isDark ? "#2A1514" : "#FBF0EE"};
      color: ${colors.lockedRed};
      border-color: ${colors.lockedRed};
    }
    .badge-active {
      background: ${isDark ? "#281F13" : "#FCF5EC"};
      color: ${colors.amber};
      border-color: ${colors.amber};
    }
    .footer {
      border-top: 1px solid ${colors.hairline};
      padding-top: 14px;
      text-align: center;
      font-size: 10px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: ${colors.textMuted};
      margin-top: 24px;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header-box">
      <div class="brand-title serif">Time Cell</div>
      <div class="brand-subtitle monospace">Focus Discipline Ledger // Instrument Record</div>
      <div class="meta-grid monospace">
        <div>GENERATED: ${dateStr}</div>
        <div>ENGINE: Monolith Offline (Zero Telemetry)</div>
      </div>
    </div>

    <!-- Metrics Summary -->
    <div class="metrics-grid monospace">
      <div class="metric-box">
        <div class="metric-label">Focus Streak</div>
        <div class="metric-value">${data.streakDays} DAYS</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">7-Day Screen Time</div>
        <div class="metric-value">${(totalWeeklyMs / (1000 * 3600)).toFixed(1)}h</div>
      </div>
      <div class="metric-box">
        <div class="metric-label">Daily Average</div>
        <div class="metric-value">${(avgWeeklyMs / (1000 * 3600)).toFixed(1)}h</div>
      </div>
    </div>

    <!-- 7-Day Activity Table -->
    <div class="section-title monospace">7-Day Activity Breakdown</div>
    <div class="card" style="padding: 0; overflow: hidden;">
      <table class="table monospace">
        <thead>
          <tr>
            <th>Day</th>
            <th>Date</th>
            <th>Duration</th>
            <th>Visual Ramp</th>
          </tr>
        </thead>
        <tbody>
          ${data.weeklyUsage
            .map((w) => {
              const hours = (w.totalUsageMs / (1000 * 3600)).toFixed(1);
              const percent = Math.min(100, Math.round((w.totalUsageMs / maxWeeklyMs) * 100));
              return `
            <tr>
              <td style="font-weight: bold;">${w.day}</td>
              <td style="color: ${colors.textMuted};">${w.dateStr}</td>
              <td>${hours}h</td>
              <td>
                <div class="bar-container">
                  <div class="bar-fill" style="width: ${percent}%;"></div>
                </div>
                <span style="font-size: 10px; color: ${colors.textMuted};">${percent}%</span>
              </td>
            </tr>
          `;
            })
            .join("")}
        </tbody>
      </table>
    </div>

    <!-- Monitored Apps -->
    <div class="section-title monospace">Monitored Applications & Limits</div>
    <div class="card" style="padding: 0; overflow: hidden;">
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
              ? `<tr><td colspan="4" style="text-align: center; color: ${colors.textMuted}; padding: 20px;">No applications monitored under active daily limits</td></tr>`
              : data.trackedApps
                  .map((app) => {
                    const statusClass = app.isLocked ? "badge-locked" : "badge-active";
                    const statusLabel = app.isLocked ? "LOCKED // SEALED" : "ACTIVE // RUNNING";
                    return `
              <tr>
                <td style="font-weight: bold; color: ${colors.text};">${app.appName}</td>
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
    </div>

    <div class="footer monospace">
      TIME CELL // ANALOG-INSPIRED DIGITAL WELLBEING • OFFLINE RECORD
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


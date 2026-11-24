import { Share } from "react-native";
import { ColorTheme, TrackedApp, WeeklyStats } from "../types";
import { getEffectiveDailyLimitMs } from "./storage";
import {
  COLOR_THEMES,
  getThemeSurfaces,
  getThemeTokens,
  resolveColorTheme,
  VALID_COLOR_THEMES,
} from "../theme/tokens";
import { sortCopy } from "../utils/sort";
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
  colorTheme?: ColorTheme;
  isDark?: boolean;
  catImageDataUri?: string;
}

interface PdfThemePalette {
  colorScheme: "light" | "dark";
  bgPage: string;
  bgCanvas: string;
  bgTableHeader: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  borderSubtle: string;
  accent: string;
  resolvedTheme: ColorTheme;
}

const inferThemeFromAccent = (accentHex?: string): ColorTheme => {
  if (!accentHex) return "coral";
  const normalized = accentHex.trim().toUpperCase();
  const matched = VALID_COLOR_THEMES.find(
    (themeKey) => COLOR_THEMES[themeKey].accentFill.toUpperCase() === normalized
  );
  return matched ?? "coral";
};

const resolvePdfThemePalette = (
  data: RangeExportData,
  safeAccentHex: string
): PdfThemePalette => {
  const hasExplicitTheme = data.colorTheme !== undefined || data.isDark !== undefined;
  const resolvedTheme = data.colorTheme
    ? resolveColorTheme(data.colorTheme)
    : inferThemeFromAccent(data.accentColor ?? safeAccentHex);

  if (!hasExplicitTheme) {
    return {
      colorScheme: "light",
      bgPage: "#FFFFFF",
      bgCanvas: "#FAF9F5",
      bgTableHeader: "#FAF9F5",
      textPrimary: "#181715",
      textSecondary: "#5F5D57",
      textTertiary: "#838079",
      borderSubtle: "#E6E3DA",
      accent: safeAccentHex,
      resolvedTheme,
    };
  }

  const isDark = Boolean(data.isDark);
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);
  const tokens = getThemeTokens(resolvedTheme, isDark);
  const accent =
    data.colorTheme && safeAccentHex === DEFAULT_ACCENT_HEX
      ? tokens.accent
      : safeAccentHex || tokens.accent;

  return {
    colorScheme: isDark ? "dark" : "light",
    bgPage: isDark ? surfaces.canvas : surfaces.surface,
    bgCanvas: isDark ? surfaces.surface : surfaces.canvas,
    bgTableHeader: isDark ? surfaces.elevated : surfaces.canvas,
    textPrimary: surfaces.textPrimary,
    textSecondary: surfaces.textSecondary,
    textTertiary: surfaces.textTertiary,
    borderSubtle: surfaces.border,
    accent,
    resolvedTheme,
  };
};

const loadPdfCatDataUri = async (colorTheme: ColorTheme): Promise<string | undefined> => {
  try {
    const { NativeBridge } = require("./nativeBridge") as typeof import("./nativeBridge");
    const rawBase64 = await NativeBridge.readRawResourceBase64(`pdf_report_cat_${colorTheme}`);
    if (rawBase64) {
      return `data:image/png;base64,${rawBase64}`;
    }
  } catch {
    // Fall back to Expo Asset loader
  }

  try {
    const { Asset } = require("expo-asset") as typeof import("expo-asset");
    const { PDF_REPORT_CAT_ASSETS } = require("../constants/profileAssets") as typeof import("../constants/profileAssets");
    const assetModule = PDF_REPORT_CAT_ASSETS[colorTheme] || PDF_REPORT_CAT_ASSETS.coral;
    const asset = Asset.fromModule(assetModule as number | string);
    await asset.downloadAsync();
    const assetUri = asset.localUri ?? asset.uri;
    if (!assetUri) return undefined;
    const base64 = await FileSystem.readAsStringAsync(assetUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return base64 ? `data:image/png;base64,${base64}` : undefined;
  } catch {
    return undefined;
  }
};

const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const DEFAULT_ACCENT_HEX = "#E8A08F";

const pad2 = (value: number): string => String(value).padStart(2, "0");

const formatLocalDateTime = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

const formatLocalIsoDate = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

const formatDisplayDate = (date: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);

const formatGeneratedTimestamp = (date: Date): string =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);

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
  const dateStr = formatLocalDateTime(now);

  const totalWeeklyMs = data.weeklyUsage.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const avgWeeklyMs = Math.round(totalWeeklyMs / Math.max(1, data.weeklyUsage.length));

  const lines: string[] = [];
  lines.push("Reclaim — Screen time report");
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
  accentHex: string = DEFAULT_ACCENT_HEX
): string => {
  const safeAccentHex = /^#[0-9a-fA-F]{6}$/.test(accentHex) ? accentHex : DEFAULT_ACCENT_HEX;
  const palette = resolvePdfThemePalette(data, safeAccentHex);
  const safeCatSrc =
    data.catImageDataUri && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data.catImageDataUri)
      ? data.catImageDataUri
      : undefined;
  const now = new Date();
  const generatedDateStr = formatGeneratedTimestamp(now);
  const generatedIsoStr = formatLocalDateTime(now).replace(" ", "T");

  const rangeStartStr = formatDisplayDate(data.fromDate);
  const rangeEndStr = formatDisplayDate(data.toDate);
  const rangeStartIso = formatLocalIsoDate(data.fromDate);
  const rangeEndIso = formatLocalIsoDate(data.toDate);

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

  const sortedAggregatedApps = sortCopy(Array.from(appMap.values()), (a, b) => b.usedMs - a.usedMs);
  const maxDayMs = Math.max(1, ...data.days.map((d) => d.totalUsageMs));
  const isSingleDay = data.days.length <= 1;

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="${palette.colorScheme}" />
  <title>Reclaim Screen Time Report</title>
  <style>
    @layer reset, tokens, layout, components;

    @page {
      size: A4 portrait;
      margin: 0;
      background-color: ${palette.bgPage};
    }

    @layer reset {
      *, *::before, *::after {
        box-sizing: border-box;
      }
      body, h1, h2, p, table, caption, th, td {
        margin: 0;
        padding: 0;
      }
    }

    @layer tokens {
      :root {
        color-scheme: ${palette.colorScheme};
        --bg-page: ${palette.bgPage};
        --bg-canvas: ${palette.bgCanvas};
        --bg-table-header: ${palette.bgTableHeader};
        --text-primary: ${palette.textPrimary};
        --text-secondary: ${palette.textSecondary};
        --text-tertiary: ${palette.textTertiary};
        --border-subtle: ${palette.borderSubtle};
        --accent: ${palette.accent};
        --font-sans: "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      }
    }

    @layer layout {
      html {
        background-color: var(--bg-page);
        min-height: 100%;
      }
      body {
        background-color: var(--bg-page);
        color: var(--text-primary);
        font-family: var(--font-sans);
        line-height: 1.45;
        font-size: 12px;
        min-height: 100vh;
        padding: 14mm 15mm;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .container {
        inline-size: 100%;
        max-inline-size: 720px;
        margin-inline: auto;
      }
      .sr-only {
        position: absolute;
        inline-size: 1px;
        block-size: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
    }

    @layer components {
      .tabular,
      .metric-value,
      .section-note,
      .num-cell {
        font-family: inherit;
        font-variant-numeric: tabular-nums;
        font-feature-settings: "tnum" 1;
      }
      .masthead {
        background-color: var(--bg-canvas);
        border: 1px solid var(--border-subtle);
        border-radius: 14px;
        padding-block: 16px;
        padding-inline: 20px;
        margin-block-end: 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }
      .masthead-main {
        flex: 1;
        min-width: 0;
      }
      .masthead-cat {
        width: 88px;
        height: 88px;
        object-fit: contain;
        flex-shrink: 0;
      }
      .brand-left {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .brand-name {
        font-size: 20px;
        font-weight: 700;
        letter-spacing: -0.025em;
        color: var(--text-primary);
      }
      .report-subtitle {
        font-size: 12.5px;
        font-weight: 500;
        color: var(--text-secondary);
        margin-block-start: 4px;
      }
      .meta-row {
        margin-block-start: 6px;
        font-size: 11.5px;
        color: var(--text-tertiary);
      }
      .metrics-strip {
        display: flex;
        background-color: var(--bg-canvas);
        border: 1px solid var(--border-subtle);
        border-radius: 14px;
        overflow: hidden;
        margin-block-end: 18px;
      }
      .metric-cell {
        flex: 1;
        padding-block: 13px;
        padding-inline: 16px;
        text-align: start;
      }
      .metric-cell:not(:first-child) {
        border-inline-start: 1px solid var(--border-subtle);
      }
      .metric-label {
        font-size: 10.5px;
        font-weight: 500;
        color: var(--text-secondary);
        margin-block-end: 4px;
      }
      .metric-value {
        font-size: 18px;
        font-weight: 700;
        letter-spacing: -0.02em;
        color: var(--text-primary);
      }
      .metric-sub {
        font-size: 10.5px;
        color: var(--text-tertiary);
        margin-block-start: 3px;
      }
      .card-section {
        background-color: var(--bg-canvas);
        border: 1px solid var(--border-subtle);
        border-radius: 14px;
        padding-block: 14px;
        padding-inline: 18px;
        margin-block-end: 16px;
      }
      .section-header {
        font-size: 13px;
        font-weight: 600;
        letter-spacing: -0.01em;
        color: var(--text-primary);
        padding-block-end: 8px;
        margin-block-end: 10px;
        border-block-end: 1px solid var(--border-subtle);
        display: flex;
        align-items: baseline;
        justify-content: space-between;
      }
      .section-heading {
        font-size: inherit;
        font-weight: inherit;
        color: inherit;
      }
      .section-note {
        font-size: 11px;
        font-weight: 500;
        color: var(--text-tertiary);
      }
      .chart-bars {
        display: flex;
        align-items: flex-end;
        block-size: 76px;
        gap: 6px;
        padding-block-start: 8px;
      }
      .chart-bar-col {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        block-size: 100%;
        justify-content: flex-end;
      }
      .chart-bar-fill {
        inline-size: 100%;
        max-inline-size: 22px;
        background-color: var(--accent);
        border-radius: 5px 5px 2px 2px;
        min-block-size: 3px;
      }
      .chart-bar-fill.is-unavailable {
        background-color: var(--bg-page);
        border: 1px solid var(--border-subtle);
      }
      .chart-bar-label {
        font-size: 9.5px;
        color: var(--text-tertiary);
        margin-block-start: 6px;
        white-space: nowrap;
      }
      .table {
        inline-size: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }
      .table th[scope="col"] {
        text-align: start;
        font-size: 10.5px;
        font-weight: 600;
        color: var(--text-tertiary);
        padding-block: 6px 8px;
        padding-inline: 6px;
        border-block-end: 1px solid var(--border-subtle);
      }
      .table tbody th[scope="row"],
      .table td {
        font-size: 12px;
        padding-block: 9px;
        padding-inline: 6px;
        vertical-align: middle;
        color: var(--text-primary);
        text-align: start;
      }
      .table tbody tr:not(:last-child) :is(th, td) {
        border-block-end: 1px solid var(--border-subtle);
      }
      .table tbody th[scope="row"] {
        font-weight: 600;
      }
      .muted-cell {
        color: var(--text-tertiary);
      }
      .secondary-cell {
        color: var(--text-secondary);
      }
      .strong-cell {
        font-weight: 600;
      }
      .empty-cell {
        text-align: center;
        color: var(--text-tertiary);
        padding-block: 16px;
      }
      .usage-cell {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 10px;
      }
      .bar-track {
        inline-size: 72px;
        block-size: 5px;
        background-color: var(--bg-page);
        border-radius: 3px;
        overflow: hidden;
        flex-shrink: 0;
      }
      .bar-inner {
        block-size: 100%;
        background-color: var(--accent);
        border-radius: 3px;
      }
      .footer {
        border-block-start: 1px solid var(--border-subtle);
        padding-block-start: 10px;
        display: flex;
        justify-content: space-between;
        font-size: 10.5px;
        color: var(--text-tertiary);
        margin-block-start: 12px;
      }

      @media print {
        thead {
          display: table-header-group;
        }
        tr, .masthead, .metrics-strip, .card-section {
          break-inside: avoid;
        }
        .section-header {
          break-after: avoid;
        }
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="masthead">
      <div class="masthead-main">
        <div class="brand-left">
          <svg width="24" height="24" viewBox="0 0 256 256" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
            <path d="M 74.39 86.55 L 156.86 69.02 C 164.6 105.4 134.35 118.17 135.88 134.32 C 141.05 149.71 173.88 149.07 181.61 185.45 L 99.14 202.98 C 91.4 166.6 121.65 153.83 120.12 137.68 C 114.95 122.29 82.12 122.93 74.39 86.55 Z" fill="var(--bg-page)" stroke="var(--text-primary)" stroke-width="10" stroke-linejoin="round" />
            <path d="M 86.67 96.61 C 104.68 97.86 133.79 91.67 149.74 83.21 C 152.47 107.98 133.4 119.64 126.45 128.72 C 116.42 123.25 94.25 120.36 86.67 96.61 Z M 112.4 193.83 L 165.77 182.48 C 155.14 168.26 141.72 164.78 134.45 166.32 C 127.17 167.87 116.33 176.51 112.4 193.83 Z" fill="${palette.accent}" />
            <path d="M 65.58 71.94 L 158.97 52.09 C 168.07 50.15 168.07 50.15 170 59.25 C 171.93 68.35 171.93 68.35 162.84 70.28 L 69.44 90.13 C 60.35 92.07 60.35 92.07 58.41 82.97 C 56.48 73.87 56.48 73.87 65.58 71.94 Z M 93.16 201.72 L 186.56 181.87 C 195.65 179.93 195.65 179.93 197.59 189.03 C 199.52 198.13 199.52 198.13 190.42 200.06 L 97.03 219.91 C 87.93 221.85 87.93 221.85 86 212.75 C 84.07 203.65 84.07 203.65 93.16 201.72 Z" fill="${palette.accent}" stroke="var(--text-primary)" stroke-width="10" stroke-linejoin="round" />
          </svg>
          <h1 class="brand-name">Reclaim</h1>
        </div>
        <p class="report-subtitle">Screen time report</p>
        <div class="meta-row">
          ${
            isSingleDay
              ? `<time datetime="${escapeHtml(rangeStartIso)}">${escapeHtml(rangeStartStr)}</time>`
              : `<time datetime="${escapeHtml(rangeStartIso)}">${escapeHtml(rangeStartStr)}</time> – <time datetime="${escapeHtml(rangeEndIso)}">${escapeHtml(rangeEndStr)}</time>`
          }
        </div>
      </div>
      ${safeCatSrc ? `<img class="masthead-cat" src="${safeCatSrc}" alt="Reclaim screen time report cat illustration" />` : ""}
    </header>

    <main>
      <section aria-label="Summary metrics" class="metrics-strip">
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
      </section>

      ${
        !isSingleDay
          ? `
      <section aria-labelledby="daily-trend-heading" class="card-section">
        <div class="section-header">
          <h2 id="daily-trend-heading" class="section-heading">Daily trend</h2>
          <span class="section-note">Peak ${formatDuration(maxDayMs)}</span>
        </div>
        <div class="chart-bars" role="img" aria-label="Daily screen time trend chart">
          ${data.days
            .map((d) => {
              const heightPct = maxDayMs > 0 ? Math.min(100, Math.max(4, Math.round((d.totalUsageMs / maxDayMs) * 100))) : 4;
              return `
            <div class="chart-bar-col">
              <div class="chart-bar-fill${d.isUnavailable ? " is-unavailable" : ""}" style="height: ${heightPct}%;"></div>
              <span class="chart-bar-label">${escapeHtml(d.shortDateStr)}</span>
            </div>
          `;
            })
            .join("")}
        </div>
      </section>
          `
          : ""
      }

      <section aria-labelledby="top-apps-heading" class="card-section">
        <div class="section-header">
          <h2 id="top-apps-heading" class="section-heading">Top apps</h2>
          <span class="section-note">${sortedAggregatedApps.length} ${sortedAggregatedApps.length === 1 ? "app" : "apps"}</span>
        </div>
        <table class="table">
          <caption class="sr-only">Top apps screen time breakdown</caption>
          <thead>
            <tr>
              <th scope="col" style="inline-size: 8%;">#</th>
              <th scope="col" style="inline-size: 50%;">App</th>
              <th scope="col" style="inline-size: 42%; text-align: end;">Time</th>
            </tr>
          </thead>
          <tbody>
            ${
              sortedAggregatedApps.length === 0
                ? `<tr><td colspan="3" class="empty-cell">No app usage recorded in this range.</td></tr>`
                : sortedAggregatedApps
                    .map((app, idx) => {
                      const shareNum = totalRecordedMs > 0 ? Math.round((app.usedMs / totalRecordedMs) * 100) : 0;
                      return `
                <tr>
                  <td class="num-cell muted-cell">${idx + 1}</td>
                  <th scope="row">${escapeHtml(app.appName)}</th>
                  <td class="num-cell" style="text-align: end;">
                    <div class="usage-cell">
                      <div class="bar-track" aria-hidden="true">
                        <div class="bar-inner" style="width: ${Math.min(100, shareNum)}%;"></div>
                      </div>
                      <span class="strong-cell">${formatDuration(app.usedMs)}</span>
                      <span class="secondary-cell" style="min-inline-size: 32px; text-align: end;">${shareNum}%</span>
                    </div>
                  </td>
                </tr>
              `;
                    })
                    .join("")
            }
          </tbody>
        </table>
      </section>

      ${
        !isSingleDay
          ? `
      <section aria-labelledby="daily-log-heading" class="card-section">
        <div class="section-header">
          <h2 id="daily-log-heading" class="section-heading">Daily breakdown</h2>
          <span class="section-note">${data.days.length} days</span>
        </div>
        <table class="table">
          <caption class="sr-only">Daily screen time breakdown</caption>
          <thead>
            <tr>
              <th scope="col" style="inline-size: 28%;">Date</th>
              <th scope="col" style="inline-size: 16%;">Total</th>
              <th scope="col">Most used</th>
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
                <th scope="row">${escapeHtml(d.dateStr)}</th>
                <td class="num-cell strong-cell">${d.isUnavailable ? "—" : formatDuration(d.totalUsageMs)}</td>
                <td class="secondary-cell">${topAppsStr}</td>
              </tr>
            `;
              })
              .join("")}
          </tbody>
        </table>
      </section>
          `
          : ""
      }
    </main>

    <footer class="footer">
      <span>Generated on-device · <time datetime="${escapeHtml(generatedIsoStr)}">${escapeHtml(generatedDateStr)}</time></span>
      <span>Reclaim</span>
    </footer>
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
  async generateRangePdf(data: RangeExportData, accentHex: string = DEFAULT_ACCENT_HEX): Promise<string> {
    const filename = formatPdfFilename(data.fromDate, data.toDate);
    const resolvedTheme = data.colorTheme
      ? resolveColorTheme(data.colorTheme)
      : inferThemeFromAccent(data.accentColor ?? accentHex);
    const catImageDataUri = data.catImageDataUri ?? (await loadPdfCatDataUri(resolvedTheme));
    const html = generateRangePdfHtml({ ...data, catImageDataUri }, accentHex);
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
  async shareRangePdf(data: RangeExportData, accentHex: string = DEFAULT_ACCENT_HEX): Promise<boolean> {
    try {
      const filename = formatPdfFilename(data.fromDate, data.toDate);
      const targetUri = await this.generateRangePdf(data, accentHex);

      try {
        const { NativeBridge } = require("./nativeBridge") as typeof import("./nativeBridge");
        const sharedNatively = await NativeBridge.shareFile(targetUri, "application/pdf", filename);
        if (sharedNatively) {
          return true;
        }
      } catch {
        // Fall through to ExpoSharing when native module helper is unavailable
      }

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
          message: content,
          title: "Reclaim — Screen time report",
        },
        {
          dialogTitle: "Share screen time report",
        }
      );

      if (result.action === Share.sharedAction) {
        return true;
      }
      return false;
    } catch (e) {
      console.error("ExportService.shareLedger error", e);
      return false;
    }
  },
};

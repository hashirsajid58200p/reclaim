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
        font-size: 10px;
        min-height: 100vh;
        padding: 15mm 16mm;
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
        border-radius: 12px;
        padding-block: 14px 12px;
        padding-inline: 18px;
        margin-block-end: 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
      }
      .masthead-main {
        flex: 1;
        min-width: 0;
      }
      .masthead-cat {
        width: 78px;
        height: 78px;
        object-fit: contain;
        flex-shrink: 0;
      }
      .brand-row {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;
      }
      .brand-left {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .brand-name {
        font-size: 17px;
        font-weight: 600;
        letter-spacing: -0.025em;
        color: var(--text-primary);
      }
      .report-subtitle {
        font-size: 10px;
        font-weight: 500;
        color: var(--text-secondary);
      }
      .meta-row {
        margin-block-start: 5px;
        font-size: 10px;
        color: var(--text-tertiary);
      }
      .metrics-strip {
        display: flex;
        background-color: var(--bg-canvas);
        border: 1px solid var(--border-subtle);
        border-radius: 8px;
        overflow: hidden;
        margin-block-end: 18px;
      }
      .metric-cell {
        flex: 1;
        padding-block: 10px;
        padding-inline: 12px;
        text-align: start;
      }
      .metric-cell:not(:first-child) {
        border-inline-start: 1px solid var(--border-subtle);
      }
      .metric-label {
        font-size: 9px;
        font-weight: 500;
        color: var(--text-secondary);
        margin-block-end: 3px;
      }
      .metric-value {
        font-size: 14px;
        font-weight: 600;
        letter-spacing: -0.02em;
        color: var(--text-primary);
      }
      .metric-sub {
        font-size: 9px;
        color: var(--text-tertiary);
        margin-block-start: 2px;
      }
      .section-header {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: -0.01em;
        color: var(--text-primary);
        padding-block-end: 5px;
        margin-block-start: 16px;
        margin-block-end: 8px;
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
        font-size: 9px;
        font-weight: 400;
        color: var(--text-tertiary);
      }
      .chart-area {
        padding-block: 6px 4px;
        padding-inline: 2px;
        margin-block-end: 16px;
        border-block-end: 1px solid var(--border-subtle);
      }
      .chart-bars {
        display: flex;
        align-items: flex-end;
        block-size: 64px;
        gap: 4px;
        padding-block-start: 6px;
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
        max-inline-size: 18px;
        background-color: var(--accent);
        border-radius: 2px 2px 0 0;
        min-block-size: 2px;
      }
      .chart-bar-fill.is-unavailable {
        background-color: var(--bg-canvas);
        border: 1px solid var(--border-subtle);
      }
      .chart-bar-label {
        font-size: 8px;
        color: var(--text-tertiary);
        margin-block-start: 4px;
        margin-block-end: 3px;
        white-space: nowrap;
      }
      .table-wrapper {
        overflow-x: auto;
        max-inline-size: 100%;
        container-type: inline-size;
        margin-block-end: 16px;
      }
      .table {
        inline-size: 100%;
        border-collapse: separate;
        border-spacing: 0;
        font-size: 10px;
      }
      .top-apps-table {
        --label-1: "#";
        --label-2: "App";
        --label-3: "Total time";
        --label-4: "Share";
      }
      .daily-log-table {
        --label-1: "Date";
        --label-2: "Total";
        --label-3: "Top apps";
      }
      .table thead {
        position: sticky;
        inset-block-start: 0;
        z-index: 1;
        background-color: var(--bg-page);
      }
      .table th[scope="col"] {
        text-align: start;
        font-size: 9px;
        font-weight: 500;
        color: var(--text-tertiary);
        padding-block: 6px;
        padding-inline: 8px;
        border-block-end: 1px solid var(--border-subtle);
      }
      .table tbody th[scope="row"],
      .table td {
        font-size: 10px;
        padding-block: 6px;
        padding-inline: 8px;
        vertical-align: middle;
        color: var(--text-primary);
        text-align: start;
      }
      .table tbody tr:not(:last-child) :is(th, td) {
        border-block-end: 1px solid var(--border-subtle);
      }
      .table tbody th[scope="row"] {
        font-weight: 500;
        background-color: var(--bg-page);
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
        padding-block: 14px;
      }
      .bar-track {
        inline-size: 80px;
        block-size: 4px;
        background-color: var(--bg-canvas);
        border: 1px solid var(--border-subtle);
        border-radius: 2px;
        display: inline-block;
        vertical-align: middle;
        margin-inline-end: 6px;
        overflow: hidden;
      }
      .bar-inner {
        block-size: 100%;
        background-color: var(--accent);
        border-radius: 1px;
      }
      .footer {
        border-block-start: 1px solid var(--border-subtle);
        padding-block-start: 8px;
        display: flex;
        justify-content: space-between;
        font-size: 9px;
        color: var(--text-tertiary);
        margin-block-start: 16px;
      }

      @container (width < 600px) {
        .table, .table thead, .table tbody, .table tr, .table th, .table td {
          display: block;
        }
        .table thead {
          display: none;
        }
        .table tbody tr {
          margin-block-end: 10px;
          border: 1px solid var(--border-subtle);
          border-radius: 8px;
          background-color: var(--bg-page);
          overflow: hidden;
        }
        .table tbody tr:not(:last-child) :is(th, td) {
          border-block-end: none;
        }
        .table tbody th[scope="row"] {
          position: sticky;
          inset-block-start: 0;
          z-index: 2;
          background-color: var(--bg-canvas);
          border-block-end: 1px solid var(--border-subtle);
        }
        .table tbody td:not(:last-child) {
          border-block-end: 1px solid var(--border-subtle);
        }
        .table td:not(.empty-cell):nth-child(1)::before {
          content: var(--label-1) ": ";
          color: var(--text-secondary);
          font-weight: 500;
        }
        .table td:not(.empty-cell):nth-child(2)::before {
          content: var(--label-2) ": ";
          color: var(--text-secondary);
          font-weight: 500;
        }
        .table td:not(.empty-cell):nth-child(3)::before {
          content: var(--label-3) ": ";
          color: var(--text-secondary);
          font-weight: 500;
        }
        .table td:not(.empty-cell):nth-child(4)::before {
          content: var(--label-4) ": ";
          color: var(--text-secondary);
          font-weight: 500;
        }
      }

      @media print {
        .table-wrapper {
          overflow: visible;
        }
        thead {
          display: table-header-group;
        }
        tr, .masthead, .metrics-strip, .chart-area {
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
        <div class="brand-row">
          <div class="brand-left">
            <svg width="18" height="18" viewBox="0 0 256 256" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
              <path fill-rule="evenodd" d="M 44 44 C 52 44 65 56 76 70 H 136 C 147 56 160 44 168 44 C 174 44 176 56 176 74 V 88 A 42 42 0 0 1 176 172 A 48 48 0 0 1 128 208 H 84 A 48 48 0 0 1 36 160 V 74 C 36 56 38 44 44 44 Z M 176 108 A 22 22 0 0 1 176 152 Z M 80 112 A 8 12 0 1 0 80 136 A 8 12 0 1 0 80 112 Z M 132 112 A 8 12 0 1 0 132 136 A 8 12 0 1 0 132 112 Z M 106 140 C 113 140 116 142.5 116 146 C 116 149 113 151 109.5 151.5 V 155 C 109.5 159 117 160 120 155 A 4.5 4.5 0 0 1 128 159 C 123 167 111 169 106 162 C 101 169 89 167 84 159 A 4.5 4.5 0 0 1 92 155 C 95 160 102.5 159 102.5 155 V 151.5 C 99 151 96 149 96 146 C 96 142.5 99 140 106 140 Z" fill="${palette.accent}" />
            </svg>
            <h1 class="brand-name">Reclaim</h1>
          </div>
          <span class="report-subtitle">Screen time report</span>
        </div>
        <div class="meta-row">
          <time datetime="${escapeHtml(rangeStartIso)}">${escapeHtml(rangeStartStr)}</time> – <time datetime="${escapeHtml(rangeEndIso)}">${escapeHtml(rangeEndStr)}</time>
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

      <section aria-labelledby="daily-trend-heading">
        <div class="section-header">
          <h2 id="daily-trend-heading" class="section-heading">Daily trend</h2>
          <span class="section-note">Max ${formatDuration(maxDayMs)}</span>
        </div>
        <div class="chart-area" role="img" aria-label="Daily screen time trend chart">
          <div class="chart-bars">
            ${data.days
              .map((d) => {
                const heightPct = maxDayMs > 0 ? Math.min(100, Math.max(3, Math.round((d.totalUsageMs / maxDayMs) * 100))) : 3;
                return `
              <div class="chart-bar-col">
                <div class="chart-bar-fill${d.isUnavailable ? " is-unavailable" : ""}" style="height: ${heightPct}%;"></div>
                <span class="chart-bar-label">${escapeHtml(d.shortDateStr)}</span>
              </div>
            `;
              })
              .join("")}
          </div>
        </div>
      </section>

      <section aria-labelledby="top-apps-heading">
        <div class="section-header">
          <h2 id="top-apps-heading" class="section-heading">Top apps</h2>
          <span class="section-note">${sortedAggregatedApps.length} ${sortedAggregatedApps.length === 1 ? "app" : "apps"}</span>
        </div>
        <div tabindex="0" role="region" aria-labelledby="top-apps-caption" class="table-wrapper">
          <table class="table top-apps-table">
            <caption id="top-apps-caption" class="sr-only">Top apps screen time breakdown</caption>
            <thead>
              <tr>
                <th scope="col" style="inline-size: 7%;">#</th>
                <th scope="col" style="inline-size: 43%;">App</th>
                <th scope="col" style="inline-size: 22%;">Total time</th>
                <th scope="col" style="inline-size: 28%;">Share</th>
              </tr>
            </thead>
            <tbody>
              ${
                sortedAggregatedApps.length === 0
                  ? `<tr><td colspan="4" class="empty-cell">No app usage recorded in this range.</td></tr>`
                  : sortedAggregatedApps
                      .map((app, idx) => {
                        const sharePct = totalRecordedMs > 0 ? ((app.usedMs / totalRecordedMs) * 100).toFixed(1) : "0.0";
                        return `
                  <tr>
                    <td class="num-cell muted-cell">${idx + 1}</td>
                    <th scope="row">${escapeHtml(app.appName)}</th>
                    <td class="num-cell strong-cell">${formatDuration(app.usedMs)}</td>
                    <td class="num-cell secondary-cell">
                      <div class="bar-track" aria-hidden="true">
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
        </div>
      </section>

      <section aria-labelledby="daily-log-heading">
        <div class="section-header">
          <h2 id="daily-log-heading" class="section-heading">Daily log</h2>
          <span class="section-note">${data.days.length} ${data.days.length === 1 ? "day" : "days"}</span>
        </div>
        <div tabindex="0" role="region" aria-labelledby="daily-log-caption" class="table-wrapper">
          <table class="table daily-log-table">
            <caption id="daily-log-caption" class="sr-only">Daily screen time log</caption>
            <thead>
              <tr>
                <th scope="col" style="inline-size: 26%;">Date</th>
                <th scope="col" style="inline-size: 18%;">Total</th>
                <th scope="col">Top apps</th>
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
        </div>
      </section>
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

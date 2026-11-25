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
  openCount?: number;
  iconUri?: string;
  iconBase64?: string;
  iconDataUri?: string;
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

const DATA_IMAGE_URI_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const RAW_BASE64_REGEX = /^[A-Za-z0-9+/=]+$/;

const normalizeAppIconDataUri = (iconDataUri?: string, iconBase64?: string): string | undefined => {
  if (iconDataUri && DATA_IMAGE_URI_REGEX.test(iconDataUri)) {
    return iconDataUri;
  }
  if (iconBase64) {
    if (DATA_IMAGE_URI_REGEX.test(iconBase64)) {
      return iconBase64;
    }
    if (RAW_BASE64_REGEX.test(iconBase64)) {
      return `data:image/png;base64,${iconBase64}`;
    }
  }
  return undefined;
};

const resolveAppIconsForPdf = async (data: RangeExportData): Promise<RangeExportData> => {
  const iconByPackage = new Map<string, string>();
  const pendingByPackage = new Map<string, string>();

  data.days.forEach((day) => {
    day.apps.forEach((app) => {
      const wasOpened = app.openCount === undefined || app.openCount > 0;
      if (!wasOpened || app.usedMs <= 0) return;

      if (iconByPackage.has(app.packageName)) return;

      const direct = normalizeAppIconDataUri(app.iconDataUri, app.iconBase64);
      if (direct) {
        iconByPackage.set(app.packageName, direct);
        pendingByPackage.delete(app.packageName);
      } else if (app.iconUri && !pendingByPackage.has(app.packageName)) {
        pendingByPackage.set(app.packageName, app.iconUri);
      }
    });
  });

  if (pendingByPackage.size > 0) {
    await Promise.all(
      Array.from(pendingByPackage.entries()).map(async ([packageName, iconUri]) => {
        try {
          const base64 = await FileSystem.readAsStringAsync(iconUri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          const normalized = normalizeAppIconDataUri(undefined, base64);
          if (normalized) {
            iconByPackage.set(packageName, normalized);
          }
        } catch {
          // Fallback to initial badge if cached icon file cannot be read
        }
      })
    );
  }

  if (iconByPackage.size === 0) return data;

  return {
    ...data,
    days: data.days.map((day) => ({
      ...day,
      apps: day.apps.map((app) => {
        const resolvedUri = iconByPackage.get(app.packageName);
        return resolvedUri ? { ...app, iconDataUri: resolvedUri } : app;
      }),
    })),
  };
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

const buildDailyTrendChartSvg = (
  days: RangeDayRecord[],
  maxDayMs: number,
  avgDailyMs: number
): string => {
  const n = Math.max(1, days.length);
  const svgW = 720;
  const svgH = 186;
  const padLeft = 54;
  const padRight = 16;
  const padTop = 28;
  const padBottom = 28;
  const plotW = svgW - padLeft - padRight;
  const plotH = svgH - padTop - padBottom;
  const baseY = padTop + plotH;

  const midLabel = formatDuration(Math.round(maxDayMs / 2));
  const topLabel = formatDuration(maxDayMs);
  const midY = (padTop + plotH / 2).toFixed(1);

  const gradDef = `
    <defs>
      <linearGradient id="trendAreaFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28" />
        <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />
      </linearGradient>
    </defs>
  `;

  const gridLines = `
    <line x1="${padLeft}" y1="${padTop}" x2="${padLeft + plotW}" y2="${padTop}" stroke="var(--border-subtle)" stroke-width="1" stroke-dasharray="3 4" />
    <text x="${padLeft - 10}" y="${padTop + 4}" text-anchor="end" font-size="11" font-weight="500" fill="var(--text-tertiary)">${escapeHtml(topLabel)}</text>
    <line x1="${padLeft}" y1="${midY}" x2="${padLeft + plotW}" y2="${midY}" stroke="var(--border-subtle)" stroke-width="1" stroke-dasharray="3 4" stroke-opacity="0.7" />
    <text x="${padLeft - 10}" y="${Number(midY) + 4}" text-anchor="end" font-size="11" font-weight="500" fill="var(--text-tertiary)">${escapeHtml(midLabel)}</text>
    <line x1="${padLeft}" y1="${baseY}" x2="${padLeft + plotW}" y2="${baseY}" stroke="var(--border-subtle)" stroke-width="1.25" />
    <text x="${padLeft - 10}" y="${baseY + 4}" text-anchor="end" font-size="11" font-weight="500" fill="var(--text-tertiary)">0m</text>
  `;

  const avgLine =
    avgDailyMs > 0 && maxDayMs > 0
      ? (() => {
          const avgY = Math.max(padTop, Math.min(baseY - 2, baseY - (avgDailyMs / maxDayMs) * plotH));
          return `<line x1="${padLeft}" y1="${avgY.toFixed(1)}" x2="${padLeft + plotW}" y2="${avgY.toFixed(1)}" stroke="var(--accent)" stroke-width="1.25" stroke-dasharray="5 4" stroke-opacity="0.55" />`;
        })()
      : "";

  let peakHighlighted = false;
  const points = days.map((d, i) => {
    const x = n === 1 ? padLeft + plotW / 2 : padLeft + (i / (n - 1)) * plotW;
    const isPeak = !d.isUnavailable && maxDayMs > 0 && d.totalUsageMs === maxDayMs && !peakHighlighted;
    if (isPeak) peakHighlighted = true;
    const ratio = d.isUnavailable || maxDayMs <= 0 ? 0 : Math.max(0, Math.min(1, d.totalUsageMs / maxDayMs));
    const y = baseY - ratio * plotH;
    return { x, y, day: d, isPeak };
  });

  // Smooth horizontal-tangent cubic Bezier curve: strictly contained within [min(y0,y1), max(y0,y1)] (zero overshoot)
  let linePath = `M ${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = ((prev.x + curr.x) / 2).toFixed(1);
    linePath += ` C ${midX},${prev.y.toFixed(1)} ${midX},${curr.y.toFixed(1)} ${curr.x.toFixed(1)},${curr.y.toFixed(1)}`;
  }

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)},${baseY} L ${points[0].x.toFixed(1)},${baseY} Z`
      : "";

  const tickSet = new Set<number>();
  if (n <= 10) {
    for (let i = 0; i < n; i++) tickSet.add(i);
  } else {
    const step = Math.ceil(n / 6);
    tickSet.add(0);
    for (let i = step; i < n - 1; i += step) {
      if (n - 1 - i >= Math.ceil(step * 0.6)) {
        tickSet.add(i);
      }
    }
    tickSet.add(n - 1);
  }

  const markersAndTicks = points
    .map((pt, i) => {
      let dotEl = "";
      let valEl = "";
      const hasUsage = !pt.day.isUnavailable && pt.day.totalUsageMs > 0;

      if (pt.isPeak) {
        dotEl = `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="5" fill="var(--accent)" stroke="var(--bg-page)" stroke-width="2" />`;
      } else if (n <= 10 || hasUsage) {
        const radius = n <= 10 ? "3.75" : "2.5";
        const fill = n <= 10 ? "var(--bg-page)" : "var(--accent)";
        const stroke = n <= 10 ? `stroke="var(--accent)" stroke-width="2"` : "";
        dotEl = `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${radius}" fill="${fill}" ${stroke} />`;
      }

      if ((n <= 10 && hasUsage) || pt.isPeak) {
        const safeTextX = Math.max(padLeft + 24, Math.min(padLeft + plotW - 24, pt.x));
        const anchor =
          n <= 10 && i === 0
            ? "start"
            : n <= 10 && i === n - 1
              ? "end"
              : "middle";
        const labelX = anchor === "start" ? Math.max(padLeft, pt.x - 4) : anchor === "end" ? Math.min(padLeft + plotW, pt.x + 4) : safeTextX;
        const labelY = Math.max(13, pt.y - 11);
        valEl = `<text x="${labelX.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="${anchor}" font-size="10.5" font-weight="${pt.isPeak ? "700" : "600"}" fill="${pt.isPeak ? "var(--text-primary)" : "var(--text-secondary)"}">${escapeHtml(formatDuration(pt.day.totalUsageMs))}</text>`;
      }

      let xLabel = "";
      if (tickSet.has(i)) {
        const anchor = i === 0 ? "start" : i === n - 1 ? "end" : "middle";
        const labelX = pt.x;
        xLabel = `<text x="${labelX.toFixed(1)}" y="${baseY + 20}" text-anchor="${anchor}" font-size="11" font-weight="500" fill="var(--text-tertiary)">${escapeHtml(pt.day.shortDateStr)}</text>`;
      }

      return `${dotEl}${valEl}${xLabel}`;
    })
    .join("");

  return `
    <svg class="trend-svg" viewBox="0 0 ${svgW} ${svgH}" width="100%" role="img" aria-label="Daily screen time trend chart">
      ${gradDef}
      ${gridLines}
      ${avgLine}
      ${areaPath ? `<path d="${areaPath}" fill="url(#trendAreaFill)" />` : ""}
      <path d="${linePath}" fill="none" stroke="var(--accent)" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" />
      ${markersAndTicks}
    </svg>
  `;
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

  // Aggregate only apps that were actually opened and have recorded usage
  const appMap = new Map<string, { appName: string; usedMs: number; iconDataUri?: string }>();
  data.days.forEach((day) => {
    day.apps.forEach((app) => {
      const wasOpened = app.openCount === undefined || app.openCount > 0;
      if (wasOpened && app.usedMs > 0) {
        const iconDataUri = normalizeAppIconDataUri(app.iconDataUri, app.iconBase64);
        const existing = appMap.get(app.packageName);
        if (existing) {
          existing.usedMs += app.usedMs;
          if (!existing.iconDataUri && iconDataUri) {
            existing.iconDataUri = iconDataUri;
          }
        } else {
          appMap.set(app.packageName, {
            appName: app.appName || app.packageName,
            usedMs: app.usedMs,
            iconDataUri,
          });
        }
      }
    });
  });

  const sortedAggregatedApps = sortCopy(
    Array.from(appMap.values()),
    (a, b) => b.usedMs - a.usedMs || a.appName.localeCompare(b.appName)
  );
  const topAppMs = Math.max(1, sortedAggregatedApps[0]?.usedMs ?? 1);
  const recordedDayValues = availableDays.map((d) => d.totalUsageMs);
  const maxDayMs = Math.max(0, ...recordedDayValues);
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
      margin: 12mm 9mm;
      background-color: ${palette.bgPage};
    }

    @layer reset {
      *, *::before, *::after {
        box-sizing: border-box;
      }
      body, h1, h2, p {
        margin: 0;
        padding: 0;
      }
    }

    @layer tokens {
      :root {
        color-scheme: ${palette.colorScheme};
        --bg-page: ${palette.bgPage};
        --bg-canvas: ${palette.bgCanvas};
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
        font-size: 16px;
        min-height: 100%;
        padding: 0;
        overflow-x: hidden;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .container {
        inline-size: 100%;
        max-inline-size: none;
        margin-inline: 0;
      }
    }

    @layer components {
      .tabular,
      .metric-value,
      .section-note,
      .app-time {
        font-family: inherit;
        font-variant-numeric: tabular-nums;
        font-feature-settings: "tnum" 1;
      }
      .masthead {
        padding-block: 0 10px;
        margin-block-end: 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 20px;
      }
      .masthead-main {
        flex: 1;
        min-width: 0;
      }
      .masthead-cat {
        width: 112px;
        height: 112px;
        object-fit: contain;
        flex-shrink: 0;
      }
      .brand-left {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .brand-name {
        font-size: 30px;
        font-weight: 700;
        letter-spacing: -0.025em;
        color: var(--text-primary);
      }
      .report-subtitle {
        font-size: 17px;
        font-weight: 500;
        color: var(--text-secondary);
        margin-block-start: 4px;
      }
      .meta-row {
        margin-block-start: 6px;
        font-size: 15px;
        font-weight: 500;
        color: var(--text-tertiary);
      }
      .metrics-strip {
        display: flex;
        padding-block: 4px 12px;
        margin-block-end: 24px;
      }
      .metric-cell {
        flex: 1;
        padding-block: 4px;
        padding-inline: 18px;
        text-align: start;
      }
      .metric-cell:first-child {
        padding-inline-start: 0;
      }
      .metric-label {
        font-size: 14.5px;
        font-weight: 500;
        color: var(--text-secondary);
        margin-block-end: 6px;
      }
      .metric-value {
        font-size: 30px;
        font-weight: 700;
        letter-spacing: -0.025em;
        color: var(--text-primary);
      }
      .report-section {
        margin-block-end: 28px;
      }
      .section-header {
        font-size: 19px;
        font-weight: 700;
        letter-spacing: -0.015em;
        color: var(--text-primary);
        padding-block-end: 4px;
        margin-block-end: 14px;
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
        font-size: 14.5px;
        font-weight: 500;
        color: var(--text-tertiary);
      }
      .chart-wrap {
        inline-size: 100%;
        padding-block-start: 4px;
        overflow: hidden;
      }
      .trend-svg {
        display: block;
        inline-size: 100%;
        block-size: auto;
        overflow: visible;
      }
      .apps-section {
        margin-block-end: 8px;
      }
      .apps-grid {
        display: block;
      }
      .apps-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        column-gap: 24px;
        align-items: start;
        margin-block-end: 20px;
      }
      .app-item {
        padding-block: 2px 6px;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .app-item-head {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }
      .app-icon {
        display: block;
        inline-size: 52px;
        block-size: 52px;
        border-radius: 12px;
        object-fit: cover;
        flex-shrink: 0;
        background-color: var(--bg-canvas);
      }
      .app-icon-fallback {
        inline-size: 52px;
        block-size: 52px;
        border-radius: 12px;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background-color: var(--bg-canvas);
        color: var(--accent);
        font-size: 22px;
        font-weight: 700;
      }
      .app-item-text {
        flex: 1;
        min-width: 0;
      }
      .app-name {
        display: block;
        font-size: 16px;
        font-weight: 600;
        line-height: 20px;
        color: var(--text-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .app-time {
        display: block;
        font-size: 17.5px;
        font-weight: 700;
        line-height: 22px;
        color: var(--text-primary);
        margin-block-start: 2px;
      }
      .bar-track {
        inline-size: 100%;
        block-size: 6px;
        background-color: var(--bg-canvas);
        border-radius: 999px;
        overflow: hidden;
      }
      .bar-inner {
        block-size: 100%;
        background-color: var(--accent);
        border-radius: 999px;
      }
      .empty-state {
        text-align: center;
        color: var(--text-tertiary);
        font-size: 15px;
        padding-block: 24px;
      }

      @media print {
        .apps-row, .app-item, .masthead, .metrics-strip, .chart-wrap {
          break-inside: avoid;
          page-break-inside: avoid;
        }
        .section-header {
          break-after: avoid;
          page-break-after: avoid;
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
          <svg width="26" height="26" viewBox="0 0 256 256" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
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
        </div>
        ${
          isSingleDay
            ? `
        <div class="metric-cell">
          <div class="metric-label">Apps opened</div>
          <div class="metric-value">${sortedAggregatedApps.length}</div>
        </div>
            `
            : `
        <div class="metric-cell">
          <div class="metric-label">Daily avg</div>
          <div class="metric-value">${formatDuration(avgDailyMs)}</div>
        </div>
        <div class="metric-cell">
          <div class="metric-label">Peak day</div>
          <div class="metric-value">${peakDay ? formatDuration((peakDay as RangeDayRecord).totalUsageMs) : "0m"}</div>
        </div>
            `
        }
      </section>

      ${
        !isSingleDay
          ? `
      <section aria-labelledby="daily-trend-heading" class="report-section">
        <div class="section-header">
          <h2 id="daily-trend-heading" class="section-heading">Daily trend</h2>
          <span class="section-note">Avg ${formatDuration(avgDailyMs)} · Peak ${formatDuration(maxDayMs)}</span>
        </div>
        <div class="chart-wrap">
          ${buildDailyTrendChartSvg(data.days, maxDayMs, avgDailyMs)}
        </div>
      </section>
          `
          : ""
      }

      <section aria-labelledby="top-apps-heading" class="apps-section">
        <div class="section-header">
          <h2 id="top-apps-heading" class="section-heading">App usage</h2>
          <span class="section-note">${sortedAggregatedApps.length} opened</span>
        </div>
        ${
          sortedAggregatedApps.length === 0
            ? `<div class="empty-state">No opened apps recorded.</div>`
            : `<div class="apps-grid">
          ${Array.from({ length: Math.ceil(sortedAggregatedApps.length / 3) }, (_, rowIndex) =>
            sortedAggregatedApps.slice(rowIndex * 3, rowIndex * 3 + 3)
          )
            .map(
              (rowApps) => `
            <div class="apps-row">
              ${rowApps
                .map((app) => {
                  const barPct = Math.min(100, Math.max(4, Math.round((app.usedMs / topAppMs) * 100)));
                  const initial = escapeHtml((app.appName || "?").trim().charAt(0).toUpperCase() || "?");
                  const iconMarkup = app.iconDataUri
                    ? `<img class="app-icon" src="${app.iconDataUri}" alt="" />`
                    : `<div class="app-icon-fallback" aria-hidden="true">${initial}</div>`;
                  return `
                <div class="app-item">
                  <div class="app-item-head">
                    ${iconMarkup}
                    <div class="app-item-text">
                      <span class="app-name">${escapeHtml(app.appName)}</span>
                      <span class="app-time">${formatDuration(app.usedMs)}</span>
                    </div>
                  </div>
                  <div class="bar-track" aria-hidden="true">
                    <div class="bar-inner" style="width: ${barPct}%;"></div>
                  </div>
                </div>
              `;
                })
                .join("")}
            </div>
          `
            )
            .join("")}
        </div>`
        }
      </section>
    </main>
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
    const dataWithIcons = await resolveAppIconsForPdf(data);
    const html = generateRangePdfHtml({ ...dataWithIcons, catImageDataUri }, accentHex);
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
   * Generates a date-range PDF and saves it directly into the device Downloads folder.
   */
  async downloadRangePdf(data: RangeExportData, accentHex: string = DEFAULT_ACCENT_HEX): Promise<string | null> {
    try {
      const filename = formatPdfFilename(data.fromDate, data.toDate);
      const targetUri = await this.generateRangePdf(data, accentHex);
      const { NativeBridge } = require("./nativeBridge") as typeof import("./nativeBridge");
      const savedPath = await NativeBridge.savePdfToDownloads(targetUri, filename);
      if (savedPath) {
        return savedPath;
      }
      return null;
    } catch (e) {
      console.error("ExportService.downloadRangePdf error", e);
      throw e;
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

import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  ActivityIndicator,
  Modal as RNModal,
  TouchableWithoutFeedback,
  BackHandler,
  Platform,
  StatusBar,
  AppState,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { InlineNotice } from "../components/ui/InlineNotice";
import { AppBreakdownCard } from "../components/charts/AppBreakdownCard";
import { getTodayDateString } from "../services/storage";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { NativeBridge } from "../services/nativeBridge";
import { WeeklyStats } from "../types";
import { sortCopy } from "../utils/sort";
import { STATS_CALENDAR_ASSETS, STATS_HERO_ASSETS } from "../constants/assets";
import { getDonutSegmentColors, getThemeSurfaces, resolveColorTheme } from "../theme/tokens";
import {
  CalendarDotsIcon,
  CaretLeftIcon,
  CaretRightIcon,
  CheckIcon,
  DownloadSimpleIcon,
  ExportIcon,
  XIcon,
} from "phosphor-react-native";
import {
  ExportService,
  formatDuration,
  MONTH_NAMES_SHORT,
  normalizeExportRange,
  RangeDayRecord,
} from "../services/exportService";
import { HapticsService } from "../services/haptics";

interface DayAppUsage {
  packageName: string;
  appName: string;
  usedMs: number;
  iconBase64?: string;
  iconUri?: string;
}

const WEEKDAY_NAMES_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const isLightHex = (hex: string): boolean => {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const c = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
};

const buildInitialMonthlyTemplate = (todayTotalUsageMs: number) => {
  const template = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    template.push({
      day: WEEKDAY_NAMES_SHORT[d.getDay()],
      dateStr: `${d.getMonth() + 1}/${d.getDate()}`,
      totalUsageMs: i === 0 ? todayTotalUsageMs : 0,
      dayOfMonth: d.getDate(),
      month: d.getMonth() + 1,
      year: d.getFullYear(),
      timestamp: d.getTime(),
    });
  }
  return template;
};

export const StatsScreen: React.FC = () => {
  const {
    effectiveTheme,
    colorTheme,
    tokens,
    todayDeviceUsage,
    todayTotalUsageMs,
    weeklyUsageStats,
    refreshUsageStats,
    permissions,
    usageError,
    isInitialized,
  } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";
  const resolvedTheme = resolveColorTheme(colorTheme);
  const surfaces = getThemeSurfaces(resolvedTheme, isDark);
  const donutColors = useMemo(
    () => getDonutSegmentColors(resolvedTheme, 10, isDark),
    [resolvedTheme, isDark]
  );
  const calendarHeatmapColors = useMemo(
    () =>
      isDark
        ? [donutColors[8], donutColors[5], donutColors[2], donutColors[0]]
        : [donutColors[9], donutColors[7], donutColors[5], donutColors[3]],
    [donutColors, isDark]
  );
  const didMountRefreshRef = useRef(false);

  const [localDay, setLocalDay] = useState(getTodayDateString);
  const [dataRetry, setDataRetry] = useState(0);
  const todayUsageRef = useRef(todayTotalUsageMs);
  todayUsageRef.current = todayTotalUsageMs;
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [historicalError, setHistoricalError] = useState<string | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const prevUsagePermRef = useRef(permissions.usageStats);
  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === "active") {
        setLocalDay(getTodayDateString());
      }
    }, 30000);
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setLocalDay(getTodayDateString());
      }
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);

  // 1. Internal Tab State: "overview" | "month"
  const [activeTab, setActiveTab] = useState<"overview" | "month">("overview");

  // 2. Overview State
  const [selectedDayOffset, setSelectedDayOffset] = useState<number>(0);
  const [historicalDayApps, setHistoricalDayApps] = useState<DayAppUsage[]>([]);
  const [isLoadingHistorical, setIsLoadingHistorical] = useState<boolean>(false);
  const [isOverviewExpanded, setIsOverviewExpanded] = useState<boolean>(false);

  const isMountedRef = useRef(true);
  const exportRunIdRef = useRef(0);
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      exportRunIdRef.current += 1;
    };
  }, []);

  // 3. 30-Day Calendar State
  const [monthlyStats, setMonthlyStats] = useState<
    Array<{
      day: string;
      dateStr: string;
      totalUsageMs: number;
      dayOfMonth?: number;
      month?: number;
      year?: number;
      timestamp?: number;
    }>
  >(() => buildInitialMonthlyTemplate(todayTotalUsageMs));
  const [selectedCalendarIndex, setSelectedCalendarIndex] = useState<number>(29);
  const [calendarDayApps, setCalendarDayApps] = useState<DayAppUsage[]>([]);
  const [isLoadingCalendarApps, setIsLoadingCalendarApps] = useState<boolean>(false);
  const [isCalendarAppsExpanded, setIsCalendarAppsExpanded] = useState<boolean>(false);

  // 4. Export Sheet State
  const [showExportSheet, setShowExportSheet] = useState<boolean>(false);
  const [exportPreset, setExportPreset] = useState<"today" | "7days" | "30days" | "custom">("today");
  const [exportFrom, setExportFrom] = useState<Date>(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [exportTo, setExportTo] = useState<Date>(() => {
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d;
  });
  const [pdfAction, setPdfAction] = useState<"download" | "share" | null>(null);
  const isGeneratingPdf = pdfAction !== null;
  const isGeneratingPdfRef = useRef<boolean>(false);
  const [datePickerTarget, setDatePickerTarget] = useState<"from" | "to" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Day boundaries and explicit retries refresh history; live today is synchronized separately.
  useEffect(() => {
    let active = true;
    setMonthlyError(null);
    setMonthlyStats(buildInitialMonthlyTemplate(todayUsageRef.current));
    NativeBridge.getMonthlyUsageStats().then((data) => {
      if (active && data.length) setMonthlyStats(data.map((item, index) =>
        index === data.length - 1 ? { ...item, totalUsageMs: todayUsageRef.current } : item));
    }).catch(() => {
      if (active) setMonthlyError("Could not load activity history.");
    });
    return () => { active = false; };
  }, [localDay, dataRetry, usageError]);

  useEffect(() => {
    if (!isInitialized) return;
    const gainedPerm = !prevUsagePermRef.current && permissions.usageStats;
    prevUsagePermRef.current = permissions.usageStats;
    if (permissions.usageStats && todayDeviceUsage.length === 0 && (!didMountRefreshRef.current || gainedPerm)) {
      didMountRefreshRef.current = true;
      refreshUsageStats();
    } else if (!didMountRefreshRef.current) {
      didMountRefreshRef.current = true;
    }
  }, [isInitialized, permissions.usageStats, todayDeviceUsage.length, refreshUsageStats]);

  useEffect(() => {
    setMonthlyStats((previous) => previous.map((item, index) =>
      index === previous.length - 1 ? { ...item, totalUsageMs: todayTotalUsageMs } : item));
  }, [todayTotalUsageMs]);

  // Load historical apps for Overview when selectedDayOffset changes
  useEffect(() => {
    setIsOverviewExpanded(false);
    setHistoricalError(null);
    if (selectedDayOffset === 0) {
      setIsLoadingHistorical(false);
      return;
    }

    let isMounted = true;
    setIsLoadingHistorical(true);
    setHistoricalDayApps([]);

    NativeBridge.getDayUsageStats(selectedDayOffset)
      .then((data) => {
        if (isMounted) {
          if (data && data.length > 0) {
            const sorted = sortCopy(data, (a, b) => b.usedMs - a.usedMs);
            setHistoricalDayApps(sorted);
          } else {
            setHistoricalDayApps([]);
          }
          setIsLoadingHistorical(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setHistoricalDayApps([]);
          setHistoricalError("Could not load activity for this date.");
          setIsLoadingHistorical(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedDayOffset, localDay, dataRetry, usageError]);

  // Reset expanded state only when selected calendar day changes (Finding 24)
  useEffect(() => {
    setIsCalendarAppsExpanded(false);
  }, [selectedCalendarIndex]);

  // Load apps for Last 30 Days tab
  useEffect(() => {
    if (monthlyStats.length === 0) return;
    setCalendarError(null);

    const offset = selectedCalendarIndex - (monthlyStats.length - 1);
    if (offset === 0) {
      setIsLoadingCalendarApps(false);
      return;
    }

    let isMounted = true;
    setIsLoadingCalendarApps(true);
    setCalendarDayApps([]);

    NativeBridge.getDayUsageStats(offset)
      .then((data) => {
        if (isMounted) {
          if (data && data.length > 0) {
            const sorted = sortCopy(data, (a, b) => b.usedMs - a.usedMs);
            setCalendarDayApps(sorted);
          } else {
            setCalendarDayApps([]);
          }
          setIsLoadingCalendarApps(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setCalendarDayApps([]);
          setCalendarError("Could not load activity for this date.");
          setIsLoadingCalendarApps(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedCalendarIndex, monthlyStats.length, localDay, dataRetry, usageError]);

  const resolvedCalendarApps: DayAppUsage[] = useMemo(() => {
    const offset = selectedCalendarIndex - (monthlyStats.length - 1);
    if (offset === 0) {
      return todayDeviceUsage.map((d) => ({
        packageName: d.packageName,
        appName: d.appName,
        usedMs: d.usedMs,
        iconUri: d.iconUri,
        iconBase64: d.iconBase64,
      }));
    }
    return calendarDayApps;
  }, [selectedCalendarIndex, monthlyStats.length, todayDeviceUsage, calendarDayApps]);

  const closeExportSheet = () => {
    exportRunIdRef.current += 1;
    isGeneratingPdfRef.current = false;
    setPdfAction(null);
    setDatePickerTarget(null);
    setShowExportSheet(false);
  };

  // Android Back Button handler for Export Sheet
  useEffect(() => {
    const onBackPress = () => {
      if (datePickerTarget) {
        setDatePickerTarget(null);
        return true;
      }
      if (showExportSheet) {
        closeExportSheet();
        return true;
      }
      return false;
    };

    const sub = BackHandler.addEventListener("hardwareBackPress", onBackPress);
    return () => sub.remove();
  }, [showExportSheet, datePickerTarget]);

  // Active weekly data for 7-day chart
  const activeWeeklyStats: WeeklyStats[] = useMemo(() => {
    if (weeklyUsageStats.length === 7) {
      return weeklyUsageStats.map((item, idx) => {
        if (idx === 6) {
          return { ...item, totalUsageMs: todayTotalUsageMs };
        }
        return item;
      });
    }
    const fallback: WeeklyStats[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      fallback.push({
        day: WEEKDAY_NAMES_SHORT[d.getDay()],
        dateStr: `${d.getMonth() + 1}/${d.getDate()}`,
        totalUsageMs: i === 0 ? todayTotalUsageMs : 0,
      });
    }
    return fallback;
  }, [weeklyUsageStats, todayTotalUsageMs, localDay]);

  const totalWeeklyMs = useMemo(() => {
    return activeWeeklyStats.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  }, [activeWeeklyStats]);

  const weeklyAverageMs = useMemo(() => {
    return Math.round(totalWeeklyMs / 7);
  }, [totalWeeklyMs]);

  // Selected Day raw apps
  const currentOverviewApps: DayAppUsage[] = useMemo(() => {
    return selectedDayOffset === 0
      ? todayDeviceUsage.map((d) => ({
          packageName: d.packageName,
          appName: d.appName,
          usedMs: d.usedMs,
          iconUri: d.iconUri,
          iconBase64: d.iconBase64,
        }))
      : historicalDayApps;
  }, [selectedDayOffset, todayDeviceUsage, historicalDayApps]);

  const selectedIndex = 6 + selectedDayOffset;
  const selectedDayTotalMs = useMemo(() => {
    if (selectedDayOffset === 0) return todayTotalUsageMs;
    const appsTotal = currentOverviewApps.reduce((acc, curr) => acc + curr.usedMs, 0);
    return appsTotal > 0 ? appsTotal : (activeWeeklyStats[selectedIndex]?.totalUsageMs ?? 0);
  }, [selectedDayOffset, todayTotalUsageMs, currentOverviewApps, activeWeeklyStats, selectedIndex]);

  // Label for overview date nav
  const getOverviewDateLabel = () => {
    const d = new Date();
    d.setDate(d.getDate() + selectedDayOffset);
    const day = d.getDate();
    const month = MONTH_NAMES_SHORT[d.getMonth()];
    if (selectedDayOffset === 0) {
      return `Today, ${day} ${month}`;
    }
    if (selectedDayOffset === -1) {
      return `Yesterday, ${day} ${month}`;
    }
    const weekday = WEEKDAY_NAMES_SHORT[d.getDay()];
    return `${weekday}, ${day} ${month}`;
  };

  // 7-day Bar Chart scaling
  const maxWeeklyUsage = Math.max(1, ...activeWeeklyStats.map((w) => w.totalUsageMs));
  const maxWeeklyHours = Math.ceil(maxWeeklyUsage / (3600 * 1000));
  const scaleMaxHours = Math.max(4, maxWeeklyHours % 2 === 0 ? maxWeeklyHours : maxWeeklyHours + 1);
  const scaleMidHours = Math.round(scaleMaxHours / 2);

  const comparisonLabel = useMemo(() => {
    if (selectedIndex > 0) {
      const prevDayMs = activeWeeklyStats[selectedIndex - 1]?.totalUsageMs ?? 0;
      const diffMs = selectedDayTotalMs - prevDayMs;
      if (prevDayMs > 0 && Math.abs(diffMs) >= 60_000) {
        const direction = diffMs < 0 ? "less" : "more";
        const prevWord = selectedDayOffset === 0 ? "yesterday" : "previous day";
        return `${formatDuration(Math.abs(diffMs))} ${direction} than ${prevWord}`;
      }
    }
    return `Daily avg ${formatDuration(weeklyAverageMs)}`;
  }, [selectedIndex, activeWeeklyStats, selectedDayTotalMs, selectedDayOffset, weeklyAverageMs]);

  const monthlyAverageMs = useMemo(() => {
    const activeDays = monthlyStats.filter((d) => d.totalUsageMs > 0);
    if (activeDays.length === 0) return 0;
    const sum = activeDays.reduce((acc, d) => acc + d.totalUsageMs, 0);
    return Math.round(sum / activeDays.length);
  }, [monthlyStats]);

  // 30-Day Range Computation
  const thirtyDayRange = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date(end);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    return { start, end };
  }, [localDay]);

  const thirtyDayRangeLabel = useMemo(() => {
    const startDay = thirtyDayRange.start.getDate();
    const startMonth = MONTH_NAMES_SHORT[thirtyDayRange.start.getMonth()];
    const endDay = thirtyDayRange.end.getDate();
    const endMonth = MONTH_NAMES_SHORT[thirtyDayRange.end.getMonth()];
    const endYear = thirtyDayRange.end.getFullYear();
    return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endYear}`;
  }, [thirtyDayRange]);

  // 30-Day Calendar Days (with weekday padding)
  const calendarCells = useMemo(() => {
    if (monthlyStats.length === 0) return [];
    const firstDate = new Date();
    firstDate.setDate(firstDate.getDate() - (monthlyStats.length - 1));
    const leadingEmptyCount = firstDate.getDay();

    const cells: Array<{
      type: "empty" | "day";
      index?: number;
      dayOfMonth?: number;
      totalUsageMs?: number;
      date?: Date;
    }> = [];

    for (let i = 0; i < leadingEmptyCount; i++) {
      cells.push({ type: "empty" });
    }

    monthlyStats.forEach((stat, idx) => {
      const d = new Date();
      d.setDate(d.getDate() - (monthlyStats.length - 1 - idx));
      cells.push({
        type: "day",
        index: idx,
        dayOfMonth: stat.dayOfMonth || d.getDate(),
        totalUsageMs: stat.totalUsageMs,
        date: d,
      });
    });

    const trailingEmptyCount = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailingEmptyCount; i++) {
      cells.push({ type: "empty" });
    }

    return cells;
  }, [monthlyStats, localDay]);

  const calendarWeeks = useMemo(() => {
    const weeks: Array<typeof calendarCells> = [];
    for (let i = 0; i < calendarCells.length; i += 7) {
      weeks.push(calendarCells.slice(i, i + 7));
    }
    return weeks;
  }, [calendarCells]);

  const maxMonthUsage = useMemo(() => {
    return Math.max(1, ...monthlyStats.map((m) => m.totalUsageMs));
  }, [monthlyStats]);

  // Calendar selected day details
  const selectedCalendarDay = monthlyStats[selectedCalendarIndex];
  const selectedCalendarDate = useMemo(() => {
    if (!selectedCalendarDay) return new Date();
    const d = new Date();
    d.setDate(d.getDate() - (monthlyStats.length - 1 - selectedCalendarIndex));
    return d;
  }, [selectedCalendarDay, monthlyStats.length, selectedCalendarIndex, localDay]);

  const selectedCalendarDateLabel = useMemo(() => {
    const weekday = WEEKDAY_NAMES_SHORT[selectedCalendarDate.getDay()];
    const day = selectedCalendarDate.getDate();
    const month = MONTH_NAMES_SHORT[selectedCalendarDate.getMonth()];
    return `${weekday}, ${day} ${month}`;
  }, [selectedCalendarDate]);

  const selectedCalendarTotalMs = useMemo(() => {
    const offset = selectedCalendarIndex - (monthlyStats.length - 1);
    if (offset === 0) return todayTotalUsageMs;
    const appsSum = resolvedCalendarApps.reduce((acc, curr) => acc + curr.usedMs, 0);
    return appsSum > 0 ? appsSum : (selectedCalendarDay?.totalUsageMs || 0);
  }, [selectedCalendarIndex, monthlyStats.length, todayTotalUsageMs, resolvedCalendarApps, selectedCalendarDay]);

  // Export Presets Handlers
  const handleSelectPreset = (preset: "today" | "7days" | "30days") => {
    HapticsService.tick();
    setExportNotice(null);
    setExportError(null);
    setExportPreset(preset);
    const to = new Date();
    to.setHours(23, 59, 59, 999);
    setExportTo(to);

    const from = new Date();
    from.setHours(0, 0, 0, 0);
    if (preset === "today") {
      setExportFrom(from);
    } else if (preset === "7days") {
      from.setDate(from.getDate() - 6);
      setExportFrom(from);
    } else if (preset === "30days") {
      from.setDate(from.getDate() - 29);
      setExportFrom(from);
    }
  };

  // Open Export Sheet
  const handleOpenExport = () => {
    HapticsService.tick();
    if (activeTab === "overview" && selectedDayOffset !== 0) {
      const targetDate = new Date();
      targetDate.setDate(targetDate.getDate() + selectedDayOffset);
      const from = new Date(targetDate);
      from.setHours(0, 0, 0, 0);
      const to = new Date(targetDate);
      to.setHours(23, 59, 59, 999);
      setExportFrom(from);
      setExportTo(to);
      setExportPreset("custom");
    } else if (activeTab === "month") {
      handleSelectPreset("30days");
    } else {
      handleSelectPreset("today");
    }
    setExportError(null);
    setExportNotice(null);
    setShowExportSheet(true);
  };

  // Execute PDF generation & Download/Share action
  const handleExportPdf = async (action: "download" | "share") => {
    if (isGeneratingPdfRef.current || isGeneratingPdf) return;
    if (!permissions.usageStats) {
      setExportError("Allow Usage access in Permissions to export activity.");
      return;
    }
    if (usageError) {
      setExportError(usageError);
      return;
    }
    const runId = ++exportRunIdRef.current;
    isGeneratingPdfRef.current = true;
    setExportError(null);
    setExportNotice(null);
    HapticsService.stamp();
    setPdfAction(action);

    try {
      const currentDate = new Date(exportFrom);
      currentDate.setHours(0, 0, 0, 0);
      const endLimit = new Date(exportTo);
      endLimit.setHours(23, 59, 59, 999);

      const todayMidnight = new Date();
      todayMidnight.setHours(0, 0, 0, 0);

      interface DayDescriptor {
        date: Date;
        offset: number;
        dateStr: string;
        shortDateStr: string;
        dayName: string;
      }

      const dayDescriptors: DayDescriptor[] = [];
      while (currentDate.getTime() <= endLimit.getTime()) {
        const offset = Math.round(
          (currentDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (offset <= 0) {
          const dayName = WEEKDAY_NAMES_SHORT[currentDate.getDay()];
          const dayOfMonth = currentDate.getDate();
          const monthShort = MONTH_NAMES_SHORT[currentDate.getMonth()];
          const year = currentDate.getFullYear();
          dayDescriptors.push({
            date: new Date(currentDate),
            offset,
            dateStr: `${dayName}, ${dayOfMonth} ${monthShort} ${year}`,
            shortDateStr: `${dayOfMonth} ${monthShort}`,
            dayName,
          });
        }
        currentDate.setDate(currentDate.getDate() + 1);
      }

      if (dayDescriptors.length === 0) {
        if (isMountedRef.current && runId === exportRunIdRef.current) {
          setExportError("No recorded dates in the selected range.");
        }
        return;
      }

      const historicalDescriptors = dayDescriptors.filter((d) => d.offset < 0);
      const historicalByOffset = new Map<number, RangeDayRecord["apps"]>();
      const CHUNK_SIZE = 4;

      for (let i = 0; i < historicalDescriptors.length; i += CHUNK_SIZE) {
        if (!isMountedRef.current || runId !== exportRunIdRef.current) return;
        const chunk = historicalDescriptors.slice(i, i + CHUNK_SIZE);
        const results = await Promise.all(
          chunk.map(async (desc) => {
            try {
              const apps = await NativeBridge.getDayUsageStats(desc.offset);
              return { offset: desc.offset, apps };
            } catch {
              throw new Error(
                `Could not load activity for ${desc.shortDateStr}. Allow Usage access and try again.`
              );
            }
          })
        );
        if (!isMountedRef.current || runId !== exportRunIdRef.current) return;
        for (const item of results) {
          historicalByOffset.set(
            item.offset,
            item.apps.map((a) => ({
              packageName: a.packageName,
              appName: a.appName,
              usedMs: a.usedMs,
              openCount: a.openCount,
              iconUri: a.iconUri,
              iconBase64: a.iconBase64,
            }))
          );
        }
      }

      if (!isMountedRef.current || runId !== exportRunIdRef.current) return;

      const daysList: RangeDayRecord[] = dayDescriptors.map((desc) => {
        if (desc.offset === 0) {
          return {
            date: desc.date,
            dateStr: desc.dateStr,
            shortDateStr: desc.shortDateStr,
            dayName: desc.dayName,
            totalUsageMs: todayTotalUsageMs,
            apps: todayDeviceUsage.map((a) => ({
              packageName: a.packageName,
              appName: a.appName,
              usedMs: a.usedMs,
              openCount: a.openCount,
              iconUri: a.iconUri,
              iconBase64: a.iconBase64,
            })),
          };
        }
        const apps = historicalByOffset.get(desc.offset) || [];
        const totalMs = apps.reduce((acc, a) => acc + a.usedMs, 0);
        return {
          date: desc.date,
          dateStr: desc.dateStr,
          shortDateStr: desc.shortDateStr,
          dayName: desc.dayName,
          totalUsageMs: totalMs,
          apps,
        };
      });

      const payload = {
        fromDate: exportFrom,
        toDate: exportTo,
        days: daysList,
        accentColor: tokens.accent,
        colorTheme: resolvedTheme,
        isDark,
      };

      if (action === "download") {
        const savedPath = await ExportService.downloadRangePdf(payload, tokens.accent);
        if (!isMountedRef.current || runId !== exportRunIdRef.current) return;
        if (savedPath) {
          setExportNotice(savedPath.replace(/^Downloads\//, ""));
        } else {
          setExportError("Could not save PDF to Downloads.");
        }
      } else {
        const success = await ExportService.shareRangePdf(payload, tokens.accent);
        if (!isMountedRef.current || runId !== exportRunIdRef.current) return;
        if (success) {
          closeExportSheet();
        } else {
          setExportError("Could not share PDF report.");
        }
      }
    } catch (err) {
      if (!isMountedRef.current || runId !== exportRunIdRef.current) return;
      console.error("Failed to generate PDF report", err);
      setExportError(
        err instanceof Error && err.message
          ? err.message
          : "Could not export PDF report."
      );
    } finally {
      if (runId === exportRunIdRef.current) {
        isGeneratingPdfRef.current = false;
        if (isMountedRef.current) {
          setPdfAction(null);
        }
      }
    }
  };

  return (
    <View className="flex-1" style={{ backgroundColor: surfaces.canvas }}>
      {/* 1. Header: "Your activity" + Export Pill + Segmented Tabs */}
      <View
        style={{
          paddingTop:
            (Platform.OS === "android"
              ? Math.max(insets.top, StatusBar.currentHeight || 0)
              : insets.top) + 16,
          paddingHorizontal: 20,
          paddingBottom: 8,
          backgroundColor: surfaces.canvas,
        }}
      >
        <View style={{ width: "100%", maxWidth: 540, alignSelf: "center" }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text
            style={{
              flex: 1,
              flexShrink: 1,
              paddingRight: 8,
              color: surfaces.textPrimary,
              fontFamily: "Inter-Bold",
              fontSize: 22,
              lineHeight: 28,
              letterSpacing: -0.35,
            }}
          >
            Your activity
          </Text>

          <SpringPressable
            haptic="tick"
            scaleTo={0.95}
            onPress={handleOpenExport}
            hitSlop={{ top: 5, bottom: 5, left: 6, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Export activity report"
            style={{
              flexDirection: "row",
              alignItems: "center",
              minHeight: 34,
              paddingVertical: 6,
              paddingHorizontal: 13,
              borderRadius: 11,
              backgroundColor: tokens.accent,
              gap: 6,
            }}
          >
            <DownloadSimpleIcon size={14} color={tokens.onAccent} weight="fill" />
            <Text
              style={{
                fontFamily: "Inter-SemiBold",
                fontSize: 12.5,
                lineHeight: 16,
                color: tokens.onAccent,
              }}
            >
              Export
            </Text>
          </SpringPressable>
        </View>

        {(usageError || monthlyError) && (
          <InlineNotice
            message={usageError || monthlyError || "Activity unavailable"}
            onRetry={() => { setDataRetry((value) => value + 1); refreshUsageStats(); }}
          />
        )}

        {/* Internal Segmented Tabs: Overview | Last 30 days */}
        <SlidingSegmentedControl
          options={[
            { label: "Overview", value: "overview" as const },
            { label: "Last 30 days", value: "month" as const },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          containerStyle={{
            marginTop: 12,
            backgroundColor: surfaces.surface,
            borderColor: surfaces.border,
          }}
          activeColor={tokens.accent}
          activeTextColor={tokens.onAccent}
          inactiveTextColor={surfaces.textSecondary}
          height={36}
          borderRadius={10}
        />
        </View>
      </View>

      {/* Main Content Area */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          width: "100%",
          maxWidth: 540,
          alignSelf: "center",
          paddingBottom: 108 + Math.max(insets.bottom, 12),
          paddingHorizontal: 20,
          paddingTop: 6,
        }}
        className="flex-1"
      >
        {activeTab === "overview" ? (
          <>
            {/* OVERVIEW: Unified Hero + 7-Day Capsule Bar Chart Card */}
            <View
              style={{
                backgroundColor: surfaces.surface,
                borderColor: surfaces.border,
                borderWidth: 1,
                borderRadius: 18,
                padding: 16,
                marginBottom: 16,
              }}
            >
              {/* Top Hero Row: Metrics Left + Cat Analytics Right */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <View style={{ flex: 1 }}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      marginBottom: 6,
                    }}
                  >
                    <SpringPressable
                      haptic="tick"
                      scaleTo={0.9}
                      disabled={selectedDayOffset <= -6}
                      onPress={() => setSelectedDayOffset((prev) => Math.max(-6, prev - 1))}
                      accessibilityRole="button"
                      accessibilityLabel="Previous day"
                      hitSlop={10}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 8,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: tokens.accent,
                        opacity: selectedDayOffset <= -6 ? 0.35 : 1,
                      }}
                    >
                      <CaretLeftIcon size={14} color={tokens.onAccent} weight="bold" />
                    </SpringPressable>

                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                      style={{
                        flexShrink: 1,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 12.5,
                        lineHeight: 16,
                        fontVariant: ["tabular-nums"],
                        color: surfaces.textSecondary,
                      }}
                    >
                      {getOverviewDateLabel()}
                    </Text>

                    <SpringPressable
                      haptic="tick"
                      scaleTo={0.9}
                      disabled={selectedDayOffset >= 0}
                      onPress={() => setSelectedDayOffset((prev) => Math.min(0, prev + 1))}
                      accessibilityRole="button"
                      accessibilityLabel="Next day"
                      hitSlop={10}
                      style={{
                        width: 24,
                        height: 24,
                        borderRadius: 8,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: tokens.accent,
                        opacity: selectedDayOffset >= 0 ? 0.35 : 1,
                      }}
                    >
                      <CaretRightIcon size={14} color={tokens.onAccent} weight="bold" />
                    </SpringPressable>
                  </View>

                  <Text
                    style={{
                      fontFamily: "Inter-Bold",
                      fontSize: 30,
                      lineHeight: 35,
                      color: surfaces.textPrimary,
                      letterSpacing: -0.6,
                      fontVariant: ["tabular-nums"],
                      includeFontPadding: false,
                    }}
                  >
                    {formatDuration(selectedDayTotalMs)}
                  </Text>

                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      fontVariant: ["tabular-nums"],
                      color: surfaces.textSecondary,
                      marginTop: 4,
                    }}
                  >
                    {comparisonLabel}
                  </Text>
                </View>

                <Image
                  source={STATS_HERO_ASSETS[resolvedTheme] || STATS_HERO_ASSETS.glacier}
                  resizeMode="contain"
                  accessible
                  accessibilityLabel="Cat checking weekly screen time chart"
                  style={{ width: 102, height: 76 }}
                />
              </View>

              {/* Soft Hairline Divider */}
              <View
                style={{
                  height: 1,
                  backgroundColor: surfaces.border,
                  marginVertical: 14,
                }}
              />

              {/* Chart Header */}
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13,
                    lineHeight: 18,
                    color: surfaces.textPrimary,
                  }}
                >
                  This week
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: surfaces.textSecondary,
                  }}
                >
                  {formatDuration(totalWeeklyMs)} total
                </Text>
              </View>

              {/* Capsule Bar Chart + Right-Aligned Y-Axis Guides */}
              <View style={{ position: "relative" }}>
                {/* Horizontal Reference Guides */}
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 30,
                    height: 112,
                    justifyContent: "space-between",
                  }}
                >
                  <View style={{ borderTopWidth: 1, borderStyle: "dashed", borderColor: surfaces.border }} />
                  <View style={{ borderTopWidth: 1, borderStyle: "dashed", borderColor: surfaces.border }} />
                  <View style={{ borderTopWidth: 1, borderColor: surfaces.border }} />
                </View>

                <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                  {/* 7 Capsule Columns */}
                  <View
                    style={{
                      flex: 1,
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                    }}
                  >
                    {activeWeeklyStats.map((item, idx) => {
                      const isSelected = idx === selectedIndex;
                      const hasUsage = item.totalUsageMs > 0;
                      const maxBarPx = 108;
                      const barHeightPx = Math.min(
                        maxBarPx,
                        Math.max(
                          hasUsage ? 16 : 5,
                          Math.round((item.totalUsageMs / (scaleMaxHours * 3600 * 1000)) * maxBarPx)
                        )
                      );
                      const dayOffset = idx - 6;
                      const barDate = new Date();
                      barDate.setDate(barDate.getDate() + dayOffset);
                      const dayNum = barDate.getDate();
                      const dayLabel = item.day
                        ? item.day.slice(0, 3).toUpperCase()
                        : WEEKDAY_NAMES_SHORT[barDate.getDay()].toUpperCase();

                      return (
                        <SpringPressable
                          key={`bar-${idx}`}
                          haptic="tick"
                          scaleTo={0.95}
                          onPress={() => setSelectedDayOffset(dayOffset)}
                          accessibilityRole="button"
                          accessibilityLabel={`${dayLabel} ${dayNum}: ${formatDuration(item.totalUsageMs)}`}
                          style={{
                            flex: 1,
                            alignItems: "center",
                          }}
                        >
                          <View
                            style={{
                              height: 112,
                              justifyContent: "flex-end",
                              alignItems: "center",
                              width: "100%",
                            }}
                          >
                            <View
                              style={{
                                width: 20,
                                height: barHeightPx,
                                backgroundColor: isSelected
                                  ? tokens.accent
                                  : hasUsage
                                  ? (isDark ? `${tokens.accent}4D` : `${tokens.accent}66`)
                                  : surfaces.canvas,
                                borderTopLeftRadius: 6,
                                borderTopRightRadius: 6,
                                borderBottomLeftRadius: 2,
                                borderBottomRightRadius: 2,
                                alignItems: "center",
                                justifyContent: "center",
                                overflow: "hidden",
                              }}
                            >
                              {isSelected && hasUsage && barHeightPx >= 48 && (
                                <Text
                                  numberOfLines={1}
                                  adjustsFontSizeToFit
                                  minimumFontScale={0.7}
                                  maxFontSizeMultiplier={1.2}
                                  style={{
                                    fontSize: 9.5,
                                    fontFamily: "Inter-SemiBold",
                                    color: tokens.onAccent,
                                    position: "absolute",
                                    width: barHeightPx - 8,
                                    height: 16,
                                    lineHeight: 15,
                                    includeFontPadding: false,
                                    textAlign: "center",
                                    textAlignVertical: "center",
                                    fontVariant: ["tabular-nums"],
                                    transform: [{ rotate: "-90deg" }],
                                  }}
                                >
                                  {formatDuration(item.totalUsageMs)}
                                </Text>
                              )}
                            </View>
                          </View>

                          {/* Two-line Date + Weekday Label Pill */}
                          <View
                            style={{
                              marginTop: 8,
                              paddingVertical: 5,
                              paddingHorizontal: 3,
                              borderRadius: 10,
                              alignItems: "center",
                              backgroundColor: isSelected ? surfaces.canvas : "transparent",
                              borderWidth: isSelected ? 1 : 0,
                              borderColor: isSelected ? tokens.accentInk : "transparent",
                              width: "100%",
                              minWidth: 0,
                            }}
                          >
                            <Text
                              numberOfLines={1}
                              maxFontSizeMultiplier={1.3}
                              style={{
                                fontFamily: isSelected ? "Inter-Bold" : "Inter-SemiBold",
                                fontSize: 11.5,
                                lineHeight: 14,
                                fontVariant: ["tabular-nums"],
                                color: isSelected ? surfaces.textPrimary : surfaces.textSecondary,
                                includeFontPadding: false,
                              }}
                            >
                              {dayNum}
                            </Text>
                            <Text
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.8}
                              maxFontSizeMultiplier={1.3}
                              style={{
                                fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Medium",
                                fontSize: 10,
                                lineHeight: 13,
                                marginTop: 1,
                                color: isSelected ? tokens.accentInk : surfaces.textTertiary,
                                includeFontPadding: false,
                              }}
                            >
                              {dayLabel}
                            </Text>
                          </View>
                        </SpringPressable>
                      );
                    })}
                  </View>

                  {/* Right Y-Axis Labels */}
                  <View
                    style={{
                      minWidth: 34,
                      height: 112,
                      justifyContent: "space-between",
                      alignItems: "flex-end",
                      paddingLeft: 4,
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.25}
                      style={{
                        fontFamily: "Inter-Medium",
                        fontSize: 10,
                        lineHeight: 13,
                        fontVariant: ["tabular-nums"],
                        color: surfaces.textTertiary,
                      }}
                    >
                      {scaleMaxHours}h
                    </Text>
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.25}
                      style={{
                        fontFamily: "Inter-Medium",
                        fontSize: 10,
                        lineHeight: 13,
                        fontVariant: ["tabular-nums"],
                        color: surfaces.textTertiary,
                      }}
                    >
                      {scaleMidHours}h
                    </Text>
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.25}
                      style={{
                        fontFamily: "Inter-Medium",
                        fontSize: 10,
                        lineHeight: 13,
                        fontVariant: ["tabular-nums"],
                        color: surfaces.textTertiary,
                      }}
                    >
                      0h
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* OVERVIEW: Most Used Apps */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 15,
                  lineHeight: 20,
                  color: surfaces.textPrimary,
                  marginBottom: 10,
                  paddingHorizontal: 2,
                }}
              >
                Most used apps
              </Text>

              <AppBreakdownCard
                apps={currentOverviewApps}
                totalMs={selectedDayTotalMs}
                isLoading={isLoadingHistorical}
                errorMessage={selectedDayOffset === 0 ? null : historicalError}
                onRetry={() => {
                  setDataRetry((value) => value + 1);
                  refreshUsageStats();
                }}
                expanded={isOverviewExpanded}
                onToggleExpanded={() => setIsOverviewExpanded((prev) => !prev)}
                tokens={tokens}
                colors={donutColors}
                formatDuration={formatDuration}
              />
            </View>
          </>
        ) : (
          /* LAST 30 DAYS TAB */
          <>
            {/* Monthly Cat Hero Card */}
            <View
              style={{
                backgroundColor: surfaces.surface,
                borderColor: surfaces.border,
                borderWidth: 1,
                borderRadius: 18,
                padding: 16,
                marginBottom: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 12.5,
                    lineHeight: 16,
                    color: surfaces.textSecondary,
                  }}
                >
                  Daily average · 30 days
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter-Bold",
                    fontSize: 28,
                    lineHeight: 33,
                    color: surfaces.textPrimary,
                    letterSpacing: -0.5,
                    fontVariant: ["tabular-nums"],
                    marginTop: 4,
                    includeFontPadding: false,
                  }}
                >
                  {formatDuration(monthlyAverageMs)}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: surfaces.textSecondary,
                    marginTop: 4,
                  }}
                >
                  {thirtyDayRangeLabel}
                </Text>
              </View>

              <Image
                source={STATS_CALENDAR_ASSETS[resolvedTheme] || STATS_CALENDAR_ASSETS.glacier}
                resizeMode="contain"
                accessible
                accessibilityLabel="Cat resting beside monthly progress calendar"
                style={{ width: 106, height: 74 }}
              />
            </View>

            {/* Calendar Heatmap Card */}
            <View
              style={{
                backgroundColor: surfaces.surface,
                borderColor: surfaces.border,
                borderWidth: 1,
                borderRadius: 16,
                marginBottom: 14,
                paddingHorizontal: 18,
                paddingVertical: 16,
              }}
            >
              {/* Header */}
              <View style={{ marginBottom: 12 }}>
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 14.5,
                    lineHeight: 19,
                    color: surfaces.textPrimary,
                    includeFontPadding: false,
                  }}
                >
                  Daily activity
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter-Regular",
                    fontSize: 12,
                    lineHeight: 17,
                    color: surfaces.textSecondary,
                    marginTop: 3,
                  }}
                >
                  Select a day to see its screen time and app breakdown.
                </Text>
              </View>

              {/* Day-of-week Column Labels */}
              <View style={{ flexDirection: "row", gap: 4, marginBottom: 6 }}>
                {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
                  <View key={`cal-dow-${idx}`} style={{ flex: 1, alignItems: "center" }}>
                    <Text style={{ fontFamily: "Inter-Medium", fontSize: 10.5, lineHeight: 14, color: surfaces.textTertiary }}>
                      {d}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Calendar Grid Rows */}
              <View style={{ gap: 4 }}>
                {calendarWeeks.map((week, weekIdx) => (
                  <View key={`week-${weekIdx}`} style={{ flexDirection: "row", gap: 4 }}>
                    {week.map((cell, colIdx) => {
                      if (cell.type === "empty") {
                        return (
                          <View
                            key={`empty-${weekIdx}-${colIdx}`}
                            style={{
                              flex: 1,
                              minHeight: 34,
                            }}
                          />
                        );
                      }

                      const isSelected = cell.index === selectedCalendarIndex;
                      const ratio = (cell.totalUsageMs || 0) / maxMonthUsage;

                      let cellBg = surfaces.canvas;
                      let cellText = surfaces.textSecondary;

                      if ((cell.totalUsageMs || 0) > 0) {
                        const levelIdx = ratio < 0.25 ? 0 : ratio < 0.5 ? 1 : ratio < 0.75 ? 2 : 3;
                        cellBg = calendarHeatmapColors[levelIdx];
                        cellText = isLightHex(cellBg)
                          ? (isDark ? tokens.onAccent : surfaces.textPrimary)
                          : "#FFFFFF";
                      }

                      return (
                        <SpringPressable
                          key={`day-${weekIdx}-${colIdx}`}
                          haptic="tick"
                          scaleTo={0.92}
                          hitSlop={{ top: 5, bottom: 5, left: 2, right: 2 }}
                          accessibilityRole="button"
                          accessibilityLabel={`${cell.date?.toLocaleDateString()}: ${formatDuration(cell.totalUsageMs || 0)}`}
                          accessibilityState={{ selected: isSelected }}
                          onPress={() => {
                            if (cell.index !== undefined) {
                              setSelectedCalendarIndex(cell.index);
                            }
                          }}
                          style={{
                            flex: 1,
                            minHeight: 34,
                            paddingVertical: 4,
                            borderRadius: 6,
                            backgroundColor: cellBg,
                            borderWidth: isSelected ? 1.5 : 1,
                            borderColor: isSelected ? surfaces.textPrimary : surfaces.border,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text
                            maxFontSizeMultiplier={1.3}
                            style={{
                              fontFamily: isSelected ? "Inter-Bold" : "Inter-Medium",
                              fontSize: 12,
                              lineHeight: 15,
                              includeFontPadding: false,
                              textAlign: "center",
                              fontVariant: ["tabular-nums"],
                              color: cellText,
                            }}
                          >
                            {cell.dayOfMonth}
                          </Text>
                        </SpringPressable>
                      );
                    })}
                  </View>
                ))}
              </View>

              {/* Simplified Heatmap Legend */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  marginTop: 12,
                }}
              >
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: surfaces.textSecondary }}>
                  Less
                </Text>
                <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
                  <View style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: surfaces.canvas, borderWidth: 1, borderColor: surfaces.border }} />
                  {calendarHeatmapColors.map((shade, idx) => (
                    <View key={`legend-${idx}`} style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: shade }} />
                  ))}
                </View>
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: surfaces.textSecondary }}>
                  More
                </Text>
              </View>
            </View>

            {/* Selected-Day Header & Metric */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "baseline",
                justifyContent: "space-between",
                marginBottom: 10,
                paddingHorizontal: 2,
              }}
            >
              <Text
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 15,
                  lineHeight: 20,
                  fontVariant: ["tabular-nums"],
                  color: surfaces.textPrimary,
                }}
              >
                {selectedCalendarDateLabel}
              </Text>
              <Text
                style={{
                  fontFamily: "Inter-Bold",
                  fontSize: 18,
                  lineHeight: 22,
                  color: tokens.accentInk,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {formatDuration(selectedCalendarTotalMs)}
              </Text>
            </View>

            {/* Selected-Day App Usage */}
            <View style={{ marginBottom: 14 }}>
              <AppBreakdownCard
                apps={resolvedCalendarApps}
                totalMs={selectedCalendarTotalMs}
                isLoading={isLoadingCalendarApps}
                errorMessage={selectedCalendarIndex === monthlyStats.length - 1 ? null : calendarError}
                onRetry={() => {
                  setDataRetry((value) => value + 1);
                  refreshUsageStats();
                }}
                expanded={isCalendarAppsExpanded}
                onToggleExpanded={() => setIsCalendarAppsExpanded((prev) => !prev)}
                tokens={tokens}
                colors={donutColors}
                formatDuration={formatDuration}
                collapsedCount={3}
              />
            </View>
          </>
        )}
      </ScrollView>

      {/* 5. EXPORT REPORT BOTTOM SHEET */}
      {showExportSheet && (
      <RNModal
        transparent
        statusBarTranslucent
        navigationBarTranslucent
        visible={showExportSheet}
        animationType="slide"
        onRequestClose={() => {
          if (datePickerTarget) setDatePickerTarget(null);
          else closeExportSheet();
        }}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" }}>
          <TouchableWithoutFeedback onPress={closeExportSheet} accessible={false}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          </TouchableWithoutFeedback>
          <View
            style={{
              width: "100%",
              maxWidth: 520,
              alignSelf: "center",
              backgroundColor: surfaces.surface,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: surfaces.border,
              paddingHorizontal: 20,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom, 20),
              maxHeight: "90%",
            }}
          >
            {/* Drag Handle */}
            <View
              style={{
                width: 36,
                height: 4,
                backgroundColor: surfaces.border,
                borderRadius: 2,
                alignSelf: "center",
                marginBottom: 12,
              }}
            />

            {/* Header: Title + Close */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 12,
              }}
            >
              <Text
                style={{
                  fontFamily: "Inter-Bold",
                  fontSize: 17,
                  lineHeight: 22,
                  color: surfaces.textPrimary,
                }}
              >
                Export PDF
              </Text>
              <SpringPressable
                haptic="tick"
                scaleTo={0.9}
                onPress={closeExportSheet}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close export sheet"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: surfaces.canvas,
                }}
              >
                <XIcon size={16} color={surfaces.textSecondary} weight="bold" />
              </SpringPressable>
            </View>

            <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} bounces={false}>
            {exportError && (
              <View
                style={{
                  backgroundColor: tokens.dangerContainer,
                  padding: 10,
                  borderRadius: 12,
                  marginBottom: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <Text
                  style={{
                    flex: 1,
                    color: tokens.danger,
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                  }}
                >
                  {exportError}
                </Text>
                {usageError ? (
                  <SpringPressable
                    haptic="tick"
                    scaleTo={0.95}
                    onPress={() => {
                      setExportError(null);
                      void refreshUsageStats();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Retry loading usage"
                    style={{ paddingHorizontal: 8, paddingVertical: 4 }}
                  >
                    <Text style={{ color: tokens.accentInk, fontFamily: "Inter-SemiBold", fontSize: 12 }}>
                      Retry
                    </Text>
                  </SpringPressable>
                ) : null}
              </View>
            )}

            {/* Quick Presets */}
            <SlidingSegmentedControl
              options={[
                { label: "Today", value: "today" as const },
                { label: "7 days", value: "7days" as const },
                { label: "30 days", value: "30days" as const },
              ]}
              value={exportPreset as "today" | "7days" | "30days"}
              onChange={(preset) => handleSelectPreset(preset)}
              containerStyle={{
                marginBottom: 12,
                backgroundColor: surfaces.canvas,
                borderColor: surfaces.border,
              }}
              activeColor={exportPreset === "custom" ? "transparent" : tokens.accent}
              activeTextColor={exportPreset === "custom" ? surfaces.textSecondary : tokens.onAccent}
              inactiveTextColor={surfaces.textSecondary}
              height={38}
              borderRadius={10}
            />

            {/* From & To Fields */}
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
              {/* From Field */}
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                onPress={() => setDatePickerTarget("from")}
                accessibilityRole="button"
                accessibilityLabel={`Select start date, currently ${exportFrom.getDate()} ${MONTH_NAMES_SHORT[exportFrom.getMonth()]} ${exportFrom.getFullYear()}`}
                style={{
                  flex: 1,
                  backgroundColor: surfaces.canvas,
                  borderWidth: 1,
                  borderColor: surfaces.border,
                  borderRadius: 12,
                  padding: 12,
                }}
              >
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: surfaces.textSecondary, marginBottom: 3 }}>
                  From
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <CalendarDotsIcon size={14} color={surfaces.textSecondary} weight="fill" />
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 12, lineHeight: 16, fontVariant: ["tabular-nums"], color: surfaces.textPrimary }}>
                    {exportFrom.getDate()} {MONTH_NAMES_SHORT[exportFrom.getMonth()]} {exportFrom.getFullYear()}
                  </Text>
                </View>
              </SpringPressable>

              {/* To Field */}
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                onPress={() => setDatePickerTarget("to")}
                accessibilityRole="button"
                accessibilityLabel={`Select end date, currently ${exportTo.getDate()} ${MONTH_NAMES_SHORT[exportTo.getMonth()]} ${exportTo.getFullYear()}`}
                style={{
                  flex: 1,
                  backgroundColor: surfaces.canvas,
                  borderWidth: 1,
                  borderColor: surfaces.border,
                  borderRadius: 12,
                  padding: 12,
                }}
              >
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: surfaces.textSecondary, marginBottom: 3 }}>
                  To
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <CalendarDotsIcon size={14} color={surfaces.textSecondary} weight="fill" />
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 12, lineHeight: 16, fontVariant: ["tabular-nums"], color: surfaces.textPrimary }}>
                    {exportTo.getDate()} {MONTH_NAMES_SHORT[exportTo.getMonth()]} {exportTo.getFullYear()}
                  </Text>
                </View>
              </SpringPressable>
            </View>

            {exportNotice && (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: surfaces.canvas,
                  borderWidth: 1,
                  borderColor: surfaces.border,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  borderRadius: 12,
                  marginBottom: 12,
                  gap: 10,
                }}
              >
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: tokens.accentContainer,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <CheckIcon size={13} color={tokens.accentInk} weight="bold" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      color: surfaces.textPrimary,
                      fontFamily: "Inter-SemiBold",
                      fontSize: 12.5,
                      lineHeight: 17,
                    }}
                  >
                    Saved to Downloads
                  </Text>
                  <Text
                    numberOfLines={1}
                    ellipsizeMode="middle"
                    style={{
                      color: surfaces.textSecondary,
                      fontFamily: "Inter-Regular",
                      fontSize: 11.5,
                      lineHeight: 16,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {exportNotice}
                  </Text>
                </View>
              </View>
            )}

            {/* Export Actions: Download | Share */}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <SpringPressable
                haptic="none"
                scaleTo={0.97}
                disabled={isGeneratingPdf}
                onPress={() => handleExportPdf("download")}
                accessibilityRole="button"
                accessibilityLabel="Download PDF"
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: surfaces.canvas,
                  borderWidth: 1,
                  borderColor: surfaces.border,
                  borderRadius: 14,
                  minHeight: 48,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  gap: 7,
                  opacity: isGeneratingPdf ? 0.7 : 1,
                }}
              >
                {pdfAction === "download" ? (
                  <ActivityIndicator size="small" color={surfaces.textPrimary} />
                ) : (
                  <>
                    <DownloadSimpleIcon size={16} color={surfaces.textPrimary} weight="fill" />
                    <Text
                      style={{
                        fontFamily: "Inter-SemiBold",
                        fontSize: 13.5,
                        lineHeight: 18,
                        color: surfaces.textPrimary,
                      }}
                    >
                      Download
                    </Text>
                  </>
                )}
              </SpringPressable>

              <SpringPressable
                haptic="none"
                scaleTo={0.97}
                disabled={isGeneratingPdf}
                onPress={() => handleExportPdf("share")}
                accessibilityRole="button"
                accessibilityLabel="Share PDF"
                style={{
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: tokens.accent,
                  borderRadius: 14,
                  minHeight: 48,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  gap: 7,
                  opacity: isGeneratingPdf ? 0.7 : 1,
                }}
              >
                {pdfAction === "share" ? (
                  <ActivityIndicator size="small" color={tokens.onAccent} />
                ) : (
                  <>
                    <ExportIcon size={16} color={tokens.onAccent} weight="bold" />
                    <Text
                      style={{
                        fontFamily: "Inter-SemiBold",
                        fontSize: 13.5,
                        lineHeight: 18,
                        color: tokens.onAccent,
                      }}
                    >
                      Share
                    </Text>
                  </>
                )}
              </SpringPressable>
            </View>
            </ScrollView>
          </View>
        </View>

        {/* Date Picker Sub-Overlay for From/To */}
        {datePickerTarget && (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              zIndex: 100,
              backgroundColor: "rgba(0,0,0,0.35)",
              justifyContent: "center",
              alignItems: "center",
              padding: 20,
            }}
          >
            <TouchableWithoutFeedback onPress={() => setDatePickerTarget(null)} accessible={false}>
              <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
            </TouchableWithoutFeedback>
            <View
              style={{
                width: "100%",
                maxWidth: 420,
                maxHeight: "80%",
                backgroundColor: surfaces.surface,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: surfaces.border,
                padding: 18,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                <Text style={{ fontFamily: "Inter-Bold", fontSize: 17, lineHeight: 22, color: surfaces.textPrimary }}>
                  Select {datePickerTarget === "from" ? "start" : "end"} date
                </Text>
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.9}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close date picker"
                  onPress={() => setDatePickerTarget(null)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: surfaces.canvas,
                  }}
                >
                  <XIcon size={16} color={surfaces.textSecondary} weight="bold" />
                </SpringPressable>
              </View>

              <ScrollView style={{ maxHeight: 280 }}>
                {Array.from({ length: 30 }).map((_, i) => {
                  const d = new Date();
                  d.setDate(d.getDate() - i);

                  const label = `${WEEKDAY_NAMES_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_SHORT[d.getMonth()]} ${d.getFullYear()}`;
                  const currentSelected = datePickerTarget === "from" ? exportFrom : exportTo;
                  const isSelectedDate = d.toDateString() === currentSelected.toDateString();
                  const rowLabel = i === 0 ? `Today (${label})` : label;

                  return (
                    <SpringPressable
                      key={`picker-date-${i}`}
                      haptic="tick"
                      scaleTo={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={rowLabel}
                      accessibilityState={{ selected: isSelectedDate }}
                      onPress={() => {
                        const target = datePickerTarget;
                        if (target) {
                          const normalized = normalizeExportRange(target, d, exportFrom, exportTo);
                          setExportFrom(normalized.from);
                          setExportTo(normalized.to);
                        }
                        setExportPreset("custom");
                        setExportNotice(null);
                        setExportError(null);
                        setDatePickerTarget(null);
                      }}
                      style={{
                        minHeight: 44,
                        justifyContent: "center",
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 10,
                        backgroundColor: isSelectedDate ? tokens.accentContainer : "transparent",
                        marginBottom: 3,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: isSelectedDate ? "Inter-SemiBold" : "Inter-Regular",
                          fontSize: 13,
                          lineHeight: 18,
                          fontVariant: ["tabular-nums"],
                          color: isSelectedDate ? tokens.accentInk : surfaces.textSecondary,
                        }}
                      >
                        {rowLabel}
                      </Text>
                    </SpringPressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        )}
      </RNModal>
      )}
    </View>
  );
};

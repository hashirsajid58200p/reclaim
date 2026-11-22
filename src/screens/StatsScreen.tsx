import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  ActivityIndicator,
  Modal as RNModal,
  TouchableWithoutFeedback,
  BackHandler,
  Platform,
  StatusBar,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { InlineNotice } from "../components/ui/InlineNotice";
import { AppBreakdownCard } from "../components/AppBreakdownCard";
import { getTodayDateString } from "../services/storage";
import { BottomNavBar } from "../components/BottomNavBar";
import { SpringPressable, SlidingSegmentedControl } from "../components/ui/AnimatedPrimitives";
import { NativeBridge } from "../services/nativeBridge";
import { WeeklyStats } from "../types";
import { sortCopy } from "../utils/sort";
import {
  ChevronLeft,
  ChevronRight,
  X,
  Calendar as CalendarIcon,
  Download,
} from "lucide-react-native";
import {
  ExportService,
  formatDuration,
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
const MONTH_NAMES_SHORT = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export const StatsScreen: React.FC = () => {
  const {
    effectiveTheme,
    tokens,
    todayDeviceUsage,
    todayTotalUsageMs,
    weeklyUsageStats,
    refreshUsageStats,
    usageError,
    isInitialized,
  } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";
  const didMountRefreshRef = useRef(false);

  const [localDay, setLocalDay] = useState(getTodayDateString);
  const [dataRetry, setDataRetry] = useState(0);
  const todayUsageRef = useRef(todayTotalUsageMs);
  todayUsageRef.current = todayTotalUsageMs;
  const [monthlyError, setMonthlyError] = useState<string | null>(null);
  const [historicalError, setHistoricalError] = useState<string | null>(null);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setLocalDay(getTodayDateString()), 30000);
    return () => clearInterval(timer);
  }, []);

  // 1. Internal Tab State: "overview" | "month"
  const [activeTab, setActiveTab] = useState<"overview" | "month">("overview");

  // 2. Overview State
  const [selectedDayOffset, setSelectedDayOffset] = useState<number>(0);
  const [historicalDayApps, setHistoricalDayApps] = useState<DayAppUsage[]>([]);
  const [isLoadingHistorical, setIsLoadingHistorical] = useState<boolean>(false);
  const [isOverviewExpanded, setIsOverviewExpanded] = useState<boolean>(false);

  // 3. 30-Day Calendar State
  const initialMonthlyTemplate = useMemo(() => {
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
  }, [todayTotalUsageMs]);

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
  >(initialMonthlyTemplate);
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
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [datePickerTarget, setDatePickerTarget] = useState<"from" | "to" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  // Day boundaries and explicit retries refresh history; live today is synchronized separately.
  useEffect(() => {
    let active = true;
    setMonthlyError(null);
    NativeBridge.getMonthlyUsageStats().then((data) => {
      if (active && data.length) setMonthlyStats(data.map((item, index) =>
        index === data.length - 1 ? { ...item, totalUsageMs: todayUsageRef.current } : item));
    }).catch(() => {
      if (active) setMonthlyError("Activity history could not be loaded");
    });
    return () => { active = false; };
  }, [localDay, dataRetry]);

  useEffect(() => {
    if (didMountRefreshRef.current) return;
    didMountRefreshRef.current = true;
    if (!isInitialized || (todayDeviceUsage.length === 0 && !usageError)) {
      refreshUsageStats();
    }
  }, [isInitialized, todayDeviceUsage.length, usageError, refreshUsageStats]);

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
          setHistoricalError("Activity for this date could not be loaded");
          setIsLoadingHistorical(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedDayOffset, localDay, dataRetry]);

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
      setCalendarDayApps(
        todayDeviceUsage.map((d) => ({
          packageName: d.packageName,
          appName: d.appName,
          usedMs: d.usedMs,
          iconUri: d.iconUri,
          iconBase64: d.iconBase64,
        }))
      );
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
          setCalendarError("Activity for this date could not be loaded");
          setIsLoadingCalendarApps(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedCalendarIndex, monthlyStats.length, localDay, dataRetry]);

  useEffect(() => {
    if (selectedCalendarIndex === monthlyStats.length - 1) {
      setCalendarDayApps(todayDeviceUsage);
    }
  }, [selectedCalendarIndex, monthlyStats.length, todayDeviceUsage]);

  // Android Back Button handler for Export Sheet
  useEffect(() => {
    const onBackPress = () => {
      if (datePickerTarget) {
        setDatePickerTarget(null);
        return true;
      }
      if (showExportSheet) {
        setShowExportSheet(false);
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
        if (idx === 6 && todayTotalUsageMs > 0) {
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
  }, [weeklyUsageStats, todayTotalUsageMs]);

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

  // 30-Day Range Computation
  const thirtyDayRange = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date(end);
    start.setDate(start.getDate() - 29);
    start.setHours(0, 0, 0, 0);
    return { start, end };
  }, []);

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
  }, [monthlyStats]);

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
  }, [selectedCalendarDay, monthlyStats.length, selectedCalendarIndex]);

  const selectedCalendarDateLabel = useMemo(() => {
    const weekday = WEEKDAY_NAMES_SHORT[selectedCalendarDate.getDay()];
    const day = selectedCalendarDate.getDate();
    const month = MONTH_NAMES_SHORT[selectedCalendarDate.getMonth()];
    return `${weekday}, ${day} ${month}`;
  }, [selectedCalendarDate]);

  const selectedCalendarTotalMs = useMemo(() => {
    const offset = selectedCalendarIndex - (monthlyStats.length - 1);
    if (offset === 0) return todayTotalUsageMs;
    const appsSum = calendarDayApps.reduce((acc, curr) => acc + curr.usedMs, 0);
    return appsSum > 0 ? appsSum : (selectedCalendarDay?.totalUsageMs || 0);
  }, [selectedCalendarIndex, monthlyStats.length, todayTotalUsageMs, calendarDayApps, selectedCalendarDay]);

  // Export Presets Handlers
  const handleSelectPreset = (preset: "today" | "7days" | "30days") => {
    HapticsService.tick();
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
    setShowExportSheet(true);
  };

  const exportDaysCount = useMemo(() => {
    const d1 = new Date(exportFrom.getFullYear(), exportFrom.getMonth(), exportFrom.getDate());
    const d2 = new Date(exportTo.getFullYear(), exportTo.getMonth(), exportTo.getDate());
    const diffDays = Math.round(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays + 1;
  }, [exportFrom, exportTo]);

  const exportSummaryLabel = useMemo(() => {
    const formatDatePart = (d: Date, includeYear: boolean) =>
      `${d.getDate()} ${MONTH_NAMES_SHORT[d.getMonth()]}${includeYear ? ` ${d.getFullYear()}` : ""}`;
    if (exportDaysCount === 1) {
      return `${formatDatePart(exportFrom, true)} · 1 day`;
    }
    const sameYear = exportFrom.getFullYear() === exportTo.getFullYear();
    return `${formatDatePart(exportFrom, !sameYear)} – ${formatDatePart(exportTo, true)} · ${exportDaysCount} days`;
  }, [exportFrom, exportTo, exportDaysCount]);

  // Execute PDF generation & share
  const handleGeneratePdf = async () => {
    if (isGeneratingPdf) return;
    if (usageError) { setExportError(usageError); return; }
    setExportError(null);
    HapticsService.stamp();
    setIsGeneratingPdf(true);

    try {
      const daysList: RangeDayRecord[] = [];
      const currentDate = new Date(exportFrom);
      currentDate.setHours(0, 0, 0, 0);
      const endLimit = new Date(exportTo);
      endLimit.setHours(23, 59, 59, 999);

      const todayMidnight = new Date();
      todayMidnight.setHours(0, 0, 0, 0);

      while (currentDate.getTime() <= endLimit.getTime()) {
        const offset = Math.round(
          (currentDate.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
        );

        const dayName = WEEKDAY_NAMES_SHORT[currentDate.getDay()];
        const dayOfMonth = currentDate.getDate();
        const monthShort = MONTH_NAMES_SHORT[currentDate.getMonth()];
        const year = currentDate.getFullYear();
        const shortDateStr = `${dayOfMonth} ${monthShort}`;
        const dateStr = `${dayName}, ${dayOfMonth} ${monthShort} ${year}`;

        if (offset === 0) {
          daysList.push({
            date: new Date(currentDate),
            dateStr,
            shortDateStr,
            dayName,
            totalUsageMs: todayTotalUsageMs,
            apps: todayDeviceUsage.map((a) => ({
              packageName: a.packageName,
              appName: a.appName,
              usedMs: a.usedMs,
            })),
          });
        } else if (offset < 0) {
          try {
            const apps = await NativeBridge.getDayUsageStats(offset);
            const totalMs = apps.reduce((acc, a) => acc + a.usedMs, 0);
            daysList.push({
              date: new Date(currentDate),
              dateStr,
              shortDateStr,
              dayName,
              totalUsageMs: totalMs,
              apps: apps.map((a) => ({
                packageName: a.packageName,
                appName: a.appName,
                usedMs: a.usedMs,
              })),
            });
          } catch {
            throw new Error(`Usage for ${shortDateStr} could not be loaded. Restore usage access and retry.`);
          }
        }

        currentDate.setDate(currentDate.getDate() + 1);
      }

      const success = await ExportService.shareRangePdf(
        {
          fromDate: exportFrom,
          toDate: exportTo,
          days: daysList,
          accentColor: tokens.accent,
        },
        tokens.accent
      );

      if (success) {
        setShowExportSheet(false);
      } else {
        setExportError("Could not generate or share PDF report");
      }
    } catch (err) {
      console.error("Failed to generate PDF report", err);
      setExportError(
        err instanceof Error && err.message
          ? err.message
          : "Could not export PDF report"
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <View className="flex-1" style={{ backgroundColor: tokens.background }}>
      {/* 1. Header: "Your activity" */}
      <View
        style={{
          paddingTop:
            Platform.OS === "android"
              ? Math.max(insets.top, StatusBar.currentHeight || 0) + 20
              : Math.max(insets.top, 20),
          paddingHorizontal: 20,
          paddingBottom: 6,
          backgroundColor: tokens.background,
        }}
      >
        <Text
          style={{
            color: tokens.textPrimary,
            fontFamily: "Inter-SemiBold",
            fontSize: 20,
            lineHeight: 26,
            letterSpacing: -0.3,
          }}
        >
          Your activity
        </Text>

        {(usageError || monthlyError) && (
          <InlineNotice
            message={usageError || monthlyError || "Activity unavailable"}
            onRetry={() => { setDataRetry((value) => value + 1); refreshUsageStats(); }}
          />
        )}

        {/* 2. Internal Segmented Tabs: Overview | Last 30 days */}
        <SlidingSegmentedControl
          options={[
            { label: "Overview", value: "overview" as const },
            { label: "Last 30 days", value: "month" as const },
          ]}
          value={activeTab}
          onChange={setActiveTab}
          containerStyle={{ marginTop: 10 }}
          activeColor={tokens.accentContainer}
          activeTextColor={tokens.onAccentContainer}
          inactiveTextColor={tokens.textSecondary}
          height={34}
          borderRadius={8}
        />
      </View>

      {/* Main Content Area */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 76 + Math.max(insets.bottom, 12), paddingHorizontal: 20, paddingTop: 10 }}
        className="flex-1"
      >
        {activeTab === "overview" ? (
          <>
            {/* OVERVIEW: Date Navigation */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 12,
                padding: 4,
                marginBottom: 10,
              }}
            >
              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                disabled={selectedDayOffset <= -6}
                onPress={() => setSelectedDayOffset((prev) => Math.max(-6, prev - 1))}
                accessibilityRole="button"
                accessibilityLabel="Previous day"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "transparent",
                  borderWidth: 1,
                  borderColor: selectedDayOffset <= -6 ? "transparent" : tokens.borderSubtle,
                  opacity: selectedDayOffset <= -6 ? 0.3 : 1,
                }}
              >
                <ChevronLeft size={16} color={tokens.textPrimary} strokeWidth={1.65} />
              </SpringPressable>

              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 13,
                  lineHeight: 18,
                  color: tokens.textPrimary,
                }}
              >
                {getOverviewDateLabel()}
              </Text>

              <SpringPressable
                haptic="tick"
                scaleTo={0.92}
                disabled={selectedDayOffset >= 0}
                onPress={() => setSelectedDayOffset((prev) => Math.min(0, prev + 1))}
                accessibilityRole="button"
                accessibilityLabel="Next day"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "transparent",
                  borderWidth: 1,
                  borderColor: selectedDayOffset >= 0 ? "transparent" : tokens.borderSubtle,
                  opacity: selectedDayOffset >= 0 ? 0.3 : 1,
                }}
              >
                <ChevronRight size={16} color={tokens.textPrimary} strokeWidth={1.65} />
              </SpringPressable>
            </View>

            {/* OVERVIEW: Screen Time & Daily Average Summary */}
            <View
              style={{
                flexDirection: "row",
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 12,
                paddingVertical: 12,
                paddingHorizontal: 12,
                marginBottom: 12,
              }}
            >
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text
                  style={{
                    fontFamily: "Inter-Regular",
                    fontSize: 11.5,
                    lineHeight: 16,
                    color: tokens.textSecondary,
                    marginBottom: 2,
                  }}
                >
                  Screen time
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 24,
                    lineHeight: 28,
                    color: tokens.textPrimary,
                    letterSpacing: -0.5,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {formatDuration(selectedDayTotalMs)}
                </Text>
              </View>

              <View
                style={{
                  width: 1,
                  backgroundColor: tokens.borderSubtle,
                  marginVertical: 2,
                }}
              />

              <View style={{ flex: 1, alignItems: "center" }}>
                <Text
                  style={{
                    fontFamily: "Inter-Regular",
                    fontSize: 11.5,
                    lineHeight: 16,
                    color: tokens.textSecondary,
                    marginBottom: 2,
                  }}
                >
                  Daily average
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 24,
                    lineHeight: 28,
                    color: tokens.textPrimary,
                    letterSpacing: -0.5,
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {formatDuration(weeklyAverageMs)}
                </Text>
              </View>
            </View>

            {/* OVERVIEW: 7-Day Activity Chart */}
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 12,
                padding: 12,
                marginBottom: 14,
              }}
            >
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
                    fontFamily: "Inter-Medium",
                    fontSize: 13,
                    lineHeight: 18,
                    color: tokens.textSecondary,
                  }}
                >
                  This week
                </Text>
                <Text
                  style={{
                    fontFamily: "Inter-Regular",
                    fontSize: 11.5,
                    lineHeight: 16,
                    fontVariant: ["tabular-nums"],
                    color: tokens.textSecondary,
                  }}
                >
                  {formatDuration(totalWeeklyMs)} total
                </Text>
              </View>

              {/* Chart Grid with Y-axis */}
              <View style={{ flexDirection: "row", height: 120 }}>
                {/* Y-Axis Labels */}
                <View
                  style={{
                    width: 32,
                    justifyContent: "space-between",
                    paddingBottom: 18,
                    alignItems: "flex-end",
                    paddingRight: 6,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, fontVariant: ["tabular-nums"], color: tokens.textSecondary }}
                  >
                    {scaleMaxHours}h
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, fontVariant: ["tabular-nums"], color: tokens.textSecondary }}
                  >
                    {scaleMidHours}h
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, fontVariant: ["tabular-nums"], color: tokens.textSecondary }}
                  >
                    0
                  </Text>
                </View>

                {/* 7 Bars */}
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
                    const maxBarPx = 96;
                    const barHeightPx = Math.min(
                      maxBarPx,
                      Math.max(hasUsage ? 14 : 3, Math.round((item.totalUsageMs / (scaleMaxHours * 3600 * 1000)) * maxBarPx))
                    );
                    const dayOffset = idx - 6;
                    const dayLabel = item.day ? (item.day.charAt(0).toUpperCase() + item.day.slice(1).toLowerCase()) : "";

                    return (
                      <SpringPressable
                        key={`bar-${idx}`}
                        haptic="tick"
                        scaleTo={0.95}
                        onPress={() => setSelectedDayOffset(dayOffset)}
                        accessibilityRole="button"
                        accessibilityLabel={`${dayLabel}: ${formatDuration(item.totalUsageMs)}`}
                        style={{
                          flex: 1,
                          alignItems: "center",
                          height: "100%",
                          justifyContent: "flex-end",
                        }}
                      >
                        {/* Bar Body */}
                        <View
                          style={{
                            width: "66%",
                            maxWidth: 20,
                            height: barHeightPx,
                            backgroundColor: isSelected
                              ? tokens.accent
                              : hasUsage
                              ? tokens.accentContainer
                              : tokens.background,
                            borderWidth: isSelected ? 0 : 1,
                            borderColor: isSelected
                              ? "transparent"
                              : hasUsage
                              ? `${tokens.accent}55`
                              : tokens.borderSubtle,
                            borderRadius: 4,
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                          }}
                        >
                          {hasUsage && barHeightPx >= 48 && (
                            <Text
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.7}
                              style={{
                                fontSize: 9.5,
                                fontFamily: "Inter-SemiBold",
                                color: isSelected ? tokens.onAccent : tokens.onAccentContainer,
                                position: "absolute",
                                width: barHeightPx - 6,
                                height: 12,
                                lineHeight: 12,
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

                        {/* Weekday Label */}
                        <Text
                          style={{
                            fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Regular",
                            fontSize: 10.5,
                            lineHeight: 14,
                            color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                            marginTop: 5,
                          }}
                        >
                          {dayLabel}
                        </Text>
                      </SpringPressable>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* OVERVIEW: App Breakdown */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 13,
                  lineHeight: 18,
                  color: tokens.textSecondary,
                  marginBottom: 8,
                  paddingHorizontal: 2,
                }}
              >
                App breakdown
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
                formatDuration={formatDuration}
              />
            </View>

            {/* OVERVIEW: Bottom Export Action */}
            <SpringPressable
              haptic="tick"
              scaleTo={0.97}
              onPress={handleOpenExport}
              accessibilityRole="button"
              accessibilityLabel="Export activity report"
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                alignSelf: "center",
                height: 38,
                paddingHorizontal: 18,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: tokens.borderSubtle,
                backgroundColor: tokens.surface,
                gap: 7,
                marginTop: 2,
                marginBottom: 16,
              }}
            >
              <Download size={16} color={tokens.accentInk} strokeWidth={1.65} />
              <Text
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 13,
                  lineHeight: 18,
                  color: tokens.textPrimary,
                }}
              >
                Export activity report
              </Text>
            </SpringPressable>
          </>
        ) : (
          /* LAST 30 DAYS TAB */
          <>
            {/* Calendar Heatmap Card */}
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 12,
                marginBottom: 12,
                padding: 12,
              }}
            >
              {/* Header */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 }}>
                <CalendarIcon size={16} color={tokens.textSecondary} strokeWidth={1.65} />
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13.5,
                    lineHeight: 18,
                    color: tokens.textPrimary,
                  }}
                >
                  {thirtyDayRangeLabel}
                </Text>
              </View>

              {/* Day-of-week Column Labels */}
              <View style={{ flexDirection: "row", gap: 4, marginBottom: 6 }}>
                {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
                  <View key={`cal-dow-${idx}`} style={{ flex: 1, alignItems: "center" }}>
                    <Text style={{ fontFamily: "Inter-Medium", fontSize: 10.5, lineHeight: 14, color: tokens.textSecondary }}>
                      {d}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Calendar Grid Rows (explicit 7-column week rows) */}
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
                              height: 34,
                            }}
                          />
                        );
                      }

                      const isSelected = cell.index === selectedCalendarIndex;
                      const ratio = (cell.totalUsageMs || 0) / maxMonthUsage;

                      let cellBg = tokens.background;
                      let cellText = tokens.textSecondary;

                      if ((cell.totalUsageMs || 0) > 0) {
                        if (ratio < 0.25) {
                          cellBg = tokens.accentContainer;
                          cellText = tokens.textPrimary;
                        } else if (ratio < 0.5) {
                          cellBg = isDark ? tokens.accent + "66" : tokens.accent + "88";
                          cellText = tokens.textPrimary;
                        } else if (ratio < 0.75) {
                          cellBg = isDark ? tokens.accent + "B3" : tokens.accent + "CC";
                          cellText = tokens.onAccent;
                        } else {
                          cellBg = tokens.accent;
                          cellText = tokens.onAccent;
                        }
                      }

                      return (
                        <SpringPressable
                          key={`day-${weekIdx}-${colIdx}`}
                          haptic="tick"
                          scaleTo={0.92}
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
                            height: 34,
                            borderRadius: 6,
                            backgroundColor: cellBg,
                            borderWidth: isSelected ? 1.5 : 1,
                            borderColor: isSelected ? tokens.textPrimary : tokens.borderSubtle,
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: isSelected ? "Inter-SemiBold" : "Inter-Medium",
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

              {/* Simplified Heatmap Legend: Less [swatches] More */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                  marginTop: 12,
                  paddingTop: 10,
                  borderTopWidth: 1,
                  borderTopColor: tokens.borderSubtle,
                }}
              >
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: tokens.textSecondary }}>
                  Less
                </Text>
                <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
                  <View style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: tokens.background, borderWidth: 1, borderColor: tokens.borderSubtle }} />
                  <View style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: tokens.accentContainer }} />
                  <View style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: isDark ? tokens.accent + "66" : tokens.accent + "88" }} />
                  <View style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: isDark ? tokens.accent + "B3" : tokens.accent + "CC" }} />
                  <View style={{ width: 10, height: 10, borderRadius: 2.5, backgroundColor: tokens.accent }} />
                </View>
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: tokens.textSecondary }}>
                  More
                </Text>
              </View>
            </View>

            {/* Selected-Day Header & Metric */}
            <View style={{ marginBottom: 12, paddingHorizontal: 2 }}>
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 12,
                  lineHeight: 16,
                  color: tokens.textSecondary,
                }}
              >
                {selectedCalendarDateLabel}
              </Text>
              <Text
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 28,
                  lineHeight: 34,
                  color: tokens.textPrimary,
                  letterSpacing: -0.5,
                  fontVariant: ["tabular-nums"],
                  marginTop: 2,
                }}
              >
                {formatDuration(selectedCalendarTotalMs)}
              </Text>
            </View>

            {/* Selected-Day App Usage */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontFamily: "Inter-Medium",
                  fontSize: 13,
                  lineHeight: 18,
                  color: tokens.textSecondary,
                  marginBottom: 8,
                  paddingHorizontal: 2,
                }}
              >
                App usage
              </Text>

              <AppBreakdownCard
                apps={calendarDayApps}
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
                formatDuration={formatDuration}
                collapsedCount={3}
              />
            </View>

            {/* LAST 30 DAYS: Bottom Export Action */}
            <SpringPressable
              haptic="tick"
              scaleTo={0.97}
              onPress={handleOpenExport}
              accessibilityRole="button"
              accessibilityLabel="Export activity report"
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                alignSelf: "center",
                height: 38,
                paddingHorizontal: 18,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: tokens.borderSubtle,
                backgroundColor: tokens.surface,
                gap: 7,
                marginTop: 2,
                marginBottom: 16,
              }}
            >
              <Download size={16} color={tokens.accentInk} strokeWidth={1.65} />
              <Text
                style={{
                  fontFamily: "Inter-SemiBold",
                  fontSize: 13,
                  lineHeight: 18,
                  color: tokens.textPrimary,
                }}
              >
                Export activity report
              </Text>
            </SpringPressable>
          </>
        )}
      </ScrollView>

      {/* Global Fixed Bottom Navigation */}
      <BottomNavBar />

      {/* 5. EXPORT REPORT BOTTOM SHEET */}
      <RNModal
        transparent
        visible={showExportSheet}
        animationType="slide"
        onRequestClose={() => {
          if (datePickerTarget) setDatePickerTarget(null);
          else setShowExportSheet(false);
        }}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" }}>
          <TouchableWithoutFeedback onPress={() => setShowExportSheet(false)} accessible={false}>
            <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
          </TouchableWithoutFeedback>
          <View
            style={{
              backgroundColor: tokens.surface,
              borderTopLeftRadius: 14,
              borderTopRightRadius: 14,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor: tokens.borderSubtle,
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom, 18),
              maxHeight: "90%",
            }}
          >
            {/* Drag Handle */}
            <View
              style={{
                width: 32,
                height: 3.5,
                backgroundColor: tokens.borderSubtle,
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
                  fontFamily: "Inter-SemiBold",
                  fontSize: 16,
                  lineHeight: 22,
                  color: tokens.textPrimary,
                }}
              >
                Export PDF
              </Text>
              <SpringPressable
                haptic="tick"
                scaleTo={0.9}
                onPress={() => setShowExportSheet(false)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Close export sheet"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "transparent",
                  borderWidth: 1,
                  borderColor: tokens.borderSubtle,
                }}
              >
                <X size={16} color={tokens.textSecondary} strokeWidth={1.65} />
              </SpringPressable>
            </View>

            {exportError && (
              <View
                style={{
                  backgroundColor: tokens.dangerContainer,
                  padding: 8,
                  borderRadius: 8,
                  marginBottom: 10,
                }}
              >
                <Text
                  style={{
                    color: tokens.danger,
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                  }}
                >
                  {exportError}
                </Text>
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
              containerStyle={{ marginBottom: 12 }}
              activeColor={exportPreset === "custom" ? "transparent" : tokens.accent}
              activeTextColor={exportPreset === "custom" ? tokens.textSecondary : tokens.onAccent}
              inactiveTextColor={tokens.textSecondary}
              height={34}
              borderRadius={8}
            />

            {/* From & To Fields */}
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 12 }}>
              {/* From Field */}
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                onPress={() => setDatePickerTarget("from")}
                style={{
                  flex: 1,
                  backgroundColor: tokens.background,
                  borderWidth: 1,
                  borderColor: tokens.borderSubtle,
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: tokens.textSecondary, marginBottom: 3 }}>
                  From
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <CalendarIcon size={14} color={tokens.textSecondary} strokeWidth={1.65} />
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 12, lineHeight: 16, fontVariant: ["tabular-nums"], color: tokens.textPrimary }}>
                    {exportFrom.getDate()} {MONTH_NAMES_SHORT[exportFrom.getMonth()]} {exportFrom.getFullYear()}
                  </Text>
                </View>
              </SpringPressable>

              {/* To Field */}
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                onPress={() => setDatePickerTarget("to")}
                style={{
                  flex: 1,
                  backgroundColor: tokens.background,
                  borderWidth: 1,
                  borderColor: tokens.borderSubtle,
                  borderRadius: 8,
                  padding: 10,
                }}
              >
                <Text style={{ fontFamily: "Inter-Regular", fontSize: 10.5, lineHeight: 14, color: tokens.textSecondary, marginBottom: 3 }}>
                  To
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                  <CalendarIcon size={14} color={tokens.textSecondary} strokeWidth={1.65} />
                  <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 12, lineHeight: 16, fontVariant: ["tabular-nums"], color: tokens.textPrimary }}>
                    {exportTo.getDate()} {MONTH_NAMES_SHORT[exportTo.getMonth()]} {exportTo.getFullYear()}
                  </Text>
                </View>
              </SpringPressable>
            </View>

            {/* Single Muted Summary Line */}
            <Text
              style={{
                fontFamily: "Inter-Regular",
                fontSize: 11.5,
                lineHeight: 16,
                fontVariant: ["tabular-nums"],
                color: tokens.textSecondary,
                textAlign: "center",
                marginBottom: 12,
              }}
            >
              {exportSummaryLabel}
            </Text>

            {/* Primary Action Button: Export PDF */}
            <SpringPressable
              haptic="none"
              scaleTo={0.97}
              disabled={isGeneratingPdf}
              onPress={handleGeneratePdf}
              accessibilityRole="button"
              accessibilityLabel="Export PDF"
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                alignSelf: "center",
                backgroundColor: tokens.accent,
                borderRadius: 8,
                height: 38,
                paddingHorizontal: 24,
                gap: 7,
                opacity: isGeneratingPdf ? 0.7 : 1,
              }}
            >
              {isGeneratingPdf ? (
                <ActivityIndicator size="small" color={tokens.onAccent} />
              ) : (
                <>
                  <Download size={16} color={tokens.onAccent} strokeWidth={1.65} />
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 13,
                      lineHeight: 18,
                      color: tokens.onAccent,
                    }}
                  >
                    Export PDF
                  </Text>
                </>
              )}
            </SpringPressable>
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
              backgroundColor: "rgba(0,0,0,0.6)",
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
                maxHeight: 380,
                backgroundColor: tokens.surface,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: tokens.borderSubtle,
                padding: 16,
              }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <Text style={{ fontFamily: "Inter-SemiBold", fontSize: 16, lineHeight: 22, color: tokens.textPrimary }}>
                  Select {datePickerTarget === "from" ? "start" : "end"} date
                </Text>
                <SpringPressable haptic="tick" scaleTo={0.9} hitSlop={8} onPress={() => setDatePickerTarget(null)}>
                  <X size={16} color={tokens.textSecondary} strokeWidth={1.65} />
                </SpringPressable>
              </View>

              <ScrollView style={{ maxHeight: 280 }}>
                {Array.from({ length: 30 }).map((_, i) => {
                  const d = new Date();
                  d.setDate(d.getDate() - i);
                  d.setHours(datePickerTarget === "from" ? 0 : 23, datePickerTarget === "from" ? 0 : 59, 59, 999);

                  const label = `${WEEKDAY_NAMES_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_SHORT[d.getMonth()]} ${d.getFullYear()}`;
                  const currentSelected = datePickerTarget === "from" ? exportFrom : exportTo;
                  const isSelectedDate = d.toDateString() === currentSelected.toDateString();

                  return (
                    <SpringPressable
                      key={`picker-date-${i}`}
                      haptic="tick"
                      scaleTo={0.98}
                      onPress={() => {
                        if (datePickerTarget === "from") {
                          if (d.getTime() > exportTo.getTime()) {
                            setExportTo(new Date(d));
                          }
                          setExportFrom(new Date(d));
                        } else {
                          if (d.getTime() < exportFrom.getTime()) {
                            setExportFrom(new Date(d));
                          }
                          setExportTo(new Date(d));
                        }
                        setExportPreset("custom");
                        setDatePickerTarget(null);
                      }}
                      style={{
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 8,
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
                          color: isSelectedDate ? tokens.onAccentContainer : tokens.textSecondary,
                        }}
                      >
                        {i === 0 ? `Today (${label})` : label}
                      </Text>
                    </SpringPressable>
                  );
                })}
              </ScrollView>
            </View>
          </View>
        )}
      </RNModal>
    </View>
  );
};

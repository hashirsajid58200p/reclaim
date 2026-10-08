import React, { useEffect, useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Modal as RNModal,
  BackHandler,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { BottomNavBar } from "../components/BottomNavBar";
import { NativeBridge } from "../services/nativeBridge";
import { WeeklyStats } from "../types";
import {
  ChevronLeft,
  ChevronRight,
  X,
  Calendar as CalendarIcon,
  Download,
  FileText,
  Check,
  ChevronDown,
  ChevronUp,
} from "lucide-react-native";
import {
  ExportService,
  formatDuration,
  formatPdfFilename,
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
  } = useApp();
  const insets = useSafeAreaInsets();
  const isDark = effectiveTheme === "dark";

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

  // Load monthly 30-day stats
  const fetchMonthlyData = () => {
    NativeBridge.getMonthlyUsageStats().then((data) => {
      if (data && data.length > 0) {
        // Synchronize with today's live foreground usage for the last day
        const synced = data.map((item, idx) => {
          if (idx === data.length - 1 && todayTotalUsageMs > 0) {
            return { ...item, totalUsageMs: todayTotalUsageMs };
          }
          return item;
        });
        setMonthlyStats(synced);
      }
    });
  };

  useEffect(() => {
    fetchMonthlyData();
  }, []);

  useEffect(() => {
    refreshUsageStats();
    const interval = setInterval(refreshUsageStats, 4000);
    return () => clearInterval(interval);
  }, [refreshUsageStats]);

  // Load historical apps for Overview when selectedDayOffset changes
  useEffect(() => {
    setIsOverviewExpanded(false);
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
            const sorted = [...data].sort((a, b) => b.usedMs - a.usedMs);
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
          setIsLoadingHistorical(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [selectedDayOffset]);

  // Reset expanded state only when selected calendar day changes (Finding 24)
  useEffect(() => {
    setIsCalendarAppsExpanded(false);
  }, [selectedCalendarIndex]);

  // Load apps for Last 30 Days tab
  useEffect(() => {
    if (monthlyStats.length === 0) return;

    const offset = selectedCalendarIndex - (monthlyStats.length - 1);
    if (offset === 0) {
      // Today: live sync without resetting expanded state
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
            const sorted = [...data].sort((a, b) => b.usedMs - a.usedMs);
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
          setIsLoadingCalendarApps(false);
        }
      });

    return () => {
      isMounted = false;
    };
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

  // Selected Day raw apps & qualifying apps (> 60s)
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

  // Requirement 9: Only show apps whose actual selected-day usage is GREATER THAN 60,000 ms
  const qualifyingOverviewApps = useMemo(() => {
    return currentOverviewApps.filter((a) => a.usedMs > 60000);
  }, [currentOverviewApps]);

  const visibleOverviewApps = useMemo(() => {
    return isOverviewExpanded ? qualifyingOverviewApps : qualifyingOverviewApps.slice(0, 6);
  }, [qualifyingOverviewApps, isOverviewExpanded]);

  const maxOverviewAppMs = useMemo(() => {
    return Math.max(1, ...qualifyingOverviewApps.map((a) => a.usedMs));
  }, [qualifyingOverviewApps]);

  // Overview selected day total (calculated from all actual usage, not filtered)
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
    // The range starts 29 days before today
    const firstDate = new Date();
    firstDate.setDate(firstDate.getDate() - (monthlyStats.length - 1));
    const leadingEmptyCount = firstDate.getDay(); // 0 = Sun, 1 = Mon, etc.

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

    // Complete trailing disabled placeholders to fill out the 7-column row (Finding 25)
    const trailingEmptyCount = (7 - (cells.length % 7)) % 7;
    for (let i = 0; i < trailingEmptyCount; i++) {
      cells.push({ type: "empty" });
    }

    return cells;
  }, [monthlyStats]);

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

  // Calendar Qualifying Apps (> 60s)
  const qualifyingCalendarApps = useMemo(() => {
    return calendarDayApps.filter((a) => a.usedMs > 60000);
  }, [calendarDayApps]);

  const visibleCalendarApps = useMemo(() => {
    return isCalendarAppsExpanded ? qualifyingCalendarApps : qualifyingCalendarApps.slice(0, 3);
  }, [qualifyingCalendarApps, isCalendarAppsExpanded]);

  const maxCalendarAppMs = useMemo(() => {
    return Math.max(1, ...qualifyingCalendarApps.map((a) => a.usedMs));
  }, [qualifyingCalendarApps]);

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
    // Default to the context: if on Overview & selectedDayOffset !== 0, select that single day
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

  // Calculate day count in selected range
  const exportDaysCount = useMemo(() => {
    const d1 = new Date(exportFrom.getFullYear(), exportFrom.getMonth(), exportFrom.getDate());
    const d2 = new Date(exportTo.getFullYear(), exportTo.getMonth(), exportTo.getDate());
    const diffDays = Math.round(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays + 1;
  }, [exportFrom, exportTo]);

  const exportFilename = useMemo(() => {
    return formatPdfFilename(exportFrom, exportTo);
  }, [exportFrom, exportTo]);

  // Execute PDF generation & share
  const handleGeneratePdf = async () => {
    if (isGeneratingPdf) return;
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
          // Today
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
          // Historical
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
            daysList.push({
              date: new Date(currentDate),
              dateStr,
              shortDateStr,
              dayName,
              totalUsageMs: 0,
              isUnavailable: true,
              apps: [],
            });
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
        setExportError("Could not generate or share PDF report. Please try again.");
      }
    } catch (err) {
      console.error("Failed to generate PDF report", err);
      setExportError("An unexpected error occurred while exporting PDF.");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <View className="flex-1" style={{ backgroundColor: tokens.background }}>
      {/* 1. Header: "Your activity" */}
      <View
        style={{
          paddingTop: Math.max(insets.top, 16) + 4,
          paddingHorizontal: 20,
          paddingBottom: 8,
          backgroundColor: tokens.background,
        }}
      >
        <Text
          style={{
            color: tokens.textPrimary,
            fontFamily: "WorkSans-Bold",
            fontSize: 28,
            letterSpacing: -0.5,
          }}
        >
          Your activity
        </Text>

        {/* 2. Internal Segmented Tabs: Overview | Last 30 days */}
        <View
          style={{
            flexDirection: "row",
            backgroundColor: isDark ? "#222222" : tokens.surfaceMuted,
            borderRadius: 14,
            padding: 4,
            marginTop: 14,
            borderWidth: 1,
            borderColor: tokens.borderSubtle,
          }}
        >
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              HapticsService.tick();
              setActiveTab("overview");
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "overview" }}
            accessibilityLabel="Overview tab"
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor:
                activeTab === "overview"
                  ? tokens.accentContainer
                  : "transparent",
            }}
          >
            <Text
              style={{
                fontFamily: activeTab === "overview" ? "WorkSans-SemiBold" : "WorkSans-Medium",
                fontSize: 14,
                color: activeTab === "overview" ? tokens.onAccentContainer : tokens.textSecondary,
              }}
            >
              Overview
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              HapticsService.tick();
              setActiveTab("month");
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "month" }}
            accessibilityLabel="Last 30 days tab"
            style={{
              flex: 1,
              paddingVertical: 9,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor:
                activeTab === "month"
                  ? tokens.accentContainer
                  : "transparent",
            }}
          >
            <Text
              style={{
                fontFamily: activeTab === "month" ? "WorkSans-SemiBold" : "WorkSans-Medium",
                fontSize: 14,
                color: activeTab === "month" ? tokens.onAccentContainer : tokens.textSecondary,
              }}
            >
              Last 30 days
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content Area */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 110, paddingHorizontal: 20, paddingTop: 10 }}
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
                borderRadius: 14,
                padding: 6,
                marginBottom: 14,
              }}
            >
              <TouchableOpacity
                activeOpacity={0.7}
                disabled={selectedDayOffset <= -29}
                onPress={() => {
                  HapticsService.tick();
                  setSelectedDayOffset((prev) => Math.max(-29, prev - 1));
                }}
                accessibilityRole="button"
                accessibilityLabel="Previous day"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selectedDayOffset <= -29 ? "transparent" : tokens.surfaceMuted,
                  opacity: selectedDayOffset <= -29 ? 0.3 : 1,
                }}
              >
                <ChevronLeft size={18} color={tokens.textPrimary} strokeWidth={2} />
              </TouchableOpacity>

              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 15,
                  color: tokens.textPrimary,
                }}
              >
                {getOverviewDateLabel()}
              </Text>

              <TouchableOpacity
                activeOpacity={0.7}
                disabled={selectedDayOffset >= 0}
                onPress={() => {
                  HapticsService.tick();
                  setSelectedDayOffset((prev) => Math.min(0, prev + 1));
                }}
                accessibilityRole="button"
                accessibilityLabel="Next day"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selectedDayOffset >= 0 ? "transparent" : tokens.surfaceMuted,
                  opacity: selectedDayOffset >= 0 ? 0.3 : 1,
                }}
              >
                <ChevronRight size={18} color={tokens.textPrimary} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            {/* OVERVIEW: Screen Time & Daily Average Summary */}
            <View
              style={{
                flexDirection: "row",
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 16,
                paddingVertical: 18,
                paddingHorizontal: 16,
                marginBottom: 16,
              }}
            >
              <View style={{ flex: 1, alignItems: "center" }}>
                <Text
                  style={{
                    fontFamily: "WorkSans-Regular",
                    fontSize: 12,
                    color: tokens.textSecondary,
                    marginBottom: 4,
                  }}
                >
                  Screen time
                </Text>
                <Text
                  style={{
                    fontFamily: "WorkSans-Bold",
                    fontSize: 26,
                    color: tokens.textPrimary,
                    letterSpacing: -0.5,
                  }}
                >
                  {formatDuration(selectedDayTotalMs)}
                </Text>
              </View>

              <View
                style={{
                  width: 1,
                  backgroundColor: tokens.borderSubtle,
                  marginVertical: 4,
                }}
              />

              <View style={{ flex: 1, alignItems: "center" }}>
                <Text
                  style={{
                    fontFamily: "WorkSans-Regular",
                    fontSize: 12,
                    color: tokens.textSecondary,
                    marginBottom: 4,
                  }}
                >
                  Daily average
                </Text>
                <Text
                  style={{
                    fontFamily: "WorkSans-Bold",
                    fontSize: 26,
                    color: tokens.textPrimary,
                    letterSpacing: -0.5,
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
                borderRadius: 16,
                padding: 16,
                marginBottom: 18,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 16,
                }}
              >
                <Text
                  style={{
                    fontFamily: "WorkSans-SemiBold",
                    fontSize: 15,
                    color: tokens.textPrimary,
                  }}
                >
                  This week
                </Text>
                <Text
                  style={{
                    fontFamily: "WorkSans-Regular",
                    fontSize: 13,
                    color: tokens.textSecondary,
                  }}
                >
                  {formatDuration(totalWeeklyMs)} total
                </Text>
              </View>

              {/* Chart Grid with Y-axis */}
              <View style={{ flexDirection: "row", height: 140 }}>
                {/* Y-Axis Labels */}
                <View
                  style={{
                    width: 28,
                    justifyContent: "space-between",
                    paddingBottom: 22,
                    alignItems: "flex-end",
                    paddingRight: 6,
                  }}
                >
                  <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 10, color: tokens.textSecondary }}>
                    {scaleMaxHours}h
                  </Text>
                  <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 10, color: tokens.textSecondary }}>
                    {scaleMidHours}h
                  </Text>
                  <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 10, color: tokens.textSecondary }}>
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
                    const maxBarPx = 72;
                    const barHeightPx = Math.min(
                      maxBarPx,
                      Math.max(6, Math.round((item.totalUsageMs / (scaleMaxHours * 3600 * 1000)) * maxBarPx))
                    );
                    const dayOffset = idx - 6;
                    const dayLabel = item.day ? (item.day.charAt(0).toUpperCase() + item.day.slice(1).toLowerCase()) : "";

                    return (
                      <TouchableOpacity
                        key={`bar-${idx}`}
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          setSelectedDayOffset(dayOffset);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${dayLabel}: ${formatDuration(item.totalUsageMs)}`}
                        style={{
                          flex: 1,
                          alignItems: "center",
                          height: "100%",
                          justifyContent: "flex-end",
                        }}
                      >
                        {/* Time Label Above Bar (only when barHeightPx < 44) */}
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.75}
                          style={{
                            fontSize: 9,
                            fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                            color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                            marginBottom: 4,
                            textAlign: "center",
                            paddingHorizontal: 1,
                            opacity: barHeightPx >= 44 ? 0 : 1,
                          }}
                        >
                          {item.totalUsageMs > 0 && barHeightPx < 44 ? formatDuration(item.totalUsageMs) : ""}
                        </Text>

                        {/* Bar Body */}
                        <View
                          style={{
                            width: "70%",
                            maxWidth: 24,
                            height: barHeightPx,
                            backgroundColor: isSelected ? tokens.accent : isDark ? tokens.accent + "66" : tokens.accent + "44",
                            borderRadius: 4,
                            borderWidth: isSelected ? 1.5 : 0,
                            borderColor: isSelected ? (isDark ? "#FFFFFF" : tokens.textPrimary) : "transparent",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                          }}
                        >
                          {barHeightPx >= 44 && item.totalUsageMs > 0 && (
                            <Text
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.7}
                              style={{
                                fontSize: 9,
                                fontFamily: "WorkSans-SemiBold",
                                color: isSelected ? tokens.onAccent : tokens.textPrimary,
                                textAlign: "center",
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
                            fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Regular",
                            fontSize: 11,
                            color: isSelected ? tokens.textPrimary : tokens.textSecondary,
                            marginTop: 6,
                          }}
                        >
                          {dayLabel}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* OVERVIEW: App Breakdown */}
            <View style={{ marginBottom: 20 }}>
              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 16,
                  color: tokens.textPrimary,
                  marginBottom: 10,
                }}
              >
                App breakdown
              </Text>

              {isLoadingHistorical ? (
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 24,
                    alignItems: "center",
                  }}
                >
                  <ActivityIndicator size="small" color={tokens.accent} />
                </View>
              ) : qualifyingOverviewApps.length === 0 ? (
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 20,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 13, color: tokens.textSecondary }}>
                    {selectedDayTotalMs > 0
                      ? "No apps used for more than a minute."
                      : "No app usage recorded for this date"}
                  </Text>
                </View>
              ) : (
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                    borderRadius: 16,
                    overflow: "hidden",
                  }}
                >
                  {visibleOverviewApps.map((app, index) => {
                    const isLast = index === visibleOverviewApps.length - 1;
                    const barWidthPct = Math.min(
                      100,
                      Math.max(4, Math.round((app.usedMs / maxOverviewAppMs) * 100))
                    );

                    return (
                      <View
                        key={`overview-app-${app.packageName}`}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          paddingVertical: 12,
                          paddingHorizontal: 16,
                          borderBottomWidth: isLast ? 0 : 1,
                          borderBottomColor: tokens.borderSubtle,
                        }}
                      >
                        {/* App Icon */}
                        {app.iconUri ? (
                          <Image
                            source={{ uri: app.iconUri }}
                            style={{ width: 36, height: 36, borderRadius: 8, marginRight: 12 }}
                            resizeMode="contain"
                          />
                        ) : app.iconBase64 ? (
                          <Image
                            source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                            style={{ width: 36, height: 36, borderRadius: 8, marginRight: 12 }}
                            resizeMode="contain"
                          />
                        ) : (
                          <View
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 8,
                              backgroundColor: tokens.surfaceMuted,
                              alignItems: "center",
                              justifyContent: "center",
                              marginRight: 12,
                            }}
                          >
                            <Text style={{ fontFamily: "WorkSans-Bold", color: tokens.textPrimary, fontSize: 14 }}>
                              {app.appName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}

                        {/* App Name and Proportional Bar */}
                        <View style={{ flex: 1, marginRight: 14 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: "WorkSans-SemiBold",
                              fontSize: 14.5,
                              color: tokens.textPrimary,
                            }}
                          >
                            {app.appName}
                          </Text>

                          {/* Thin Proportional Usage Bar */}
                          <View
                            style={{
                              width: "100%",
                              height: 4,
                              backgroundColor: tokens.surfaceMuted,
                              borderRadius: 2,
                              marginTop: 6,
                              overflow: "hidden",
                            }}
                          >
                            <View
                              style={{
                                width: `${barWidthPct}%`,
                                height: "100%",
                                backgroundColor: tokens.accent,
                                borderRadius: 2,
                              }}
                            />
                          </View>
                        </View>

                        {/* Right-aligned Duration */}
                        <Text
                          style={{
                            fontFamily: "SpaceMono-Regular",
                            fontSize: 13,
                            color: tokens.textPrimary,
                          }}
                        >
                          {formatDuration(app.usedMs)}
                        </Text>
                      </View>
                    );
                  })}

                  {/* Show Remaining Apps Button */}
                  {qualifyingOverviewApps.length > 6 && (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.tick();
                        setIsOverviewExpanded(!isOverviewExpanded);
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        paddingVertical: 14,
                        borderTopWidth: 1,
                        borderTopColor: tokens.borderSubtle,
                        gap: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: "WorkSans-SemiBold",
                          fontSize: 13,
                          color: tokens.accent,
                        }}
                      >
                        {isOverviewExpanded ? "Show fewer apps" : "Show remaining apps"}
                      </Text>
                      {isOverviewExpanded ? (
                        <ChevronUp size={16} color={tokens.accent} />
                      ) : (
                        <ChevronDown size={16} color={tokens.accent} />
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {/* OVERVIEW: Bottom Export Action */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleOpenExport}
              accessibilityRole="button"
              accessibilityLabel="Export activity report"
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 14,
                borderRadius: 14,
                borderWidth: 1.5,
                borderColor: tokens.accent,
                gap: 8,
                marginTop: 6,
                marginBottom: 20,
              }}
            >
              <Download size={18} color={tokens.accent} strokeWidth={2} />
              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 15,
                  color: tokens.accent,
                }}
              >
                Export activity report
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          /* LAST 30 DAYS TAB */
          <>
            {/* 30-Day Range Navigation */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 14,
                padding: 6,
                marginBottom: 14,
              }}
            >
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  HapticsService.tick();
                }}
                accessibilityRole="button"
                accessibilityLabel="Previous range"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: tokens.surfaceMuted,
                }}
              >
                <ChevronLeft size={18} color={tokens.textPrimary} strokeWidth={2} />
              </TouchableOpacity>

              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 15,
                  color: tokens.textPrimary,
                }}
              >
                {thirtyDayRangeLabel}
              </Text>

              <TouchableOpacity
                activeOpacity={0.7}
                disabled={true}
                accessibilityRole="button"
                accessibilityLabel="Next range"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "transparent",
                  opacity: 0.3,
                }}
              >
                <ChevronRight size={18} color={tokens.textPrimary} strokeWidth={2} />
              </TouchableOpacity>
            </View>

            {/* Calendar Heatmap Card */}
            <View
              style={{
                backgroundColor: tokens.surface,
                borderColor: tokens.borderSubtle,
                borderWidth: 1,
                borderRadius: 16,
                padding: 16,
                marginBottom: 16,
              }}
            >
              {/* Header */}
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <CalendarIcon size={18} color={tokens.accent} />
                <View>
                  <Text
                    style={{
                      fontFamily: "WorkSans-SemiBold",
                      fontSize: 15,
                      color: tokens.textPrimary,
                    }}
                  >
                    Last 30 days activity
                  </Text>
                  <Text
                    style={{
                      fontFamily: "WorkSans-Regular",
                      fontSize: 11,
                      color: tokens.textSecondary,
                      marginTop: 1,
                    }}
                  >
                    Tap a day to see details
                  </Text>
                </View>
              </View>

              {/* Day-of-week Column Labels */}
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
                {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
                  <View key={`cal-dow-${idx}`} style={{ width: "13%", alignItems: "center" }}>
                    <Text style={{ fontFamily: "WorkSans-Medium", fontSize: 11, color: tokens.textSecondary }}>
                      {d}
                    </Text>
                  </View>
                ))}
              </View>

              {/* Calendar Grid Cells */}
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
                {calendarCells.map((cell, idx) => {
                  if (cell.type === "empty") {
                    return (
                      <View
                        key={`empty-${idx}`}
                        style={{
                          width: "13%",
                          aspectRatio: 1,
                        }}
                      />
                    );
                  }

                  const isSelected = cell.index === selectedCalendarIndex;
                  const ratio = (cell.totalUsageMs || 0) / maxMonthUsage;

                  let cellBg = tokens.surfaceMuted;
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
                    <TouchableOpacity
                      key={`day-${idx}`}
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.tick();
                        if (cell.index !== undefined) {
                          setSelectedCalendarIndex(cell.index);
                        }
                      }}
                      style={{
                        width: "13%",
                        aspectRatio: 1,
                        borderRadius: 8,
                        backgroundColor: cellBg,
                        borderWidth: isSelected ? 2 : 1,
                        borderColor: isSelected
                          ? isDark
                            ? "#FFFFFF"
                            : tokens.textPrimary
                          : tokens.borderSubtle,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: isSelected ? "WorkSans-Bold" : "WorkSans-Medium",
                          fontSize: 12,
                          color: cellText,
                        }}
                      >
                        {cell.dayOfMonth}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Simplified Heatmap Legend: Less [swatches] More */}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  marginTop: 16,
                  paddingTop: 12,
                  borderTopWidth: 1,
                  borderTopColor: tokens.borderSubtle,
                }}
              >
                <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 11, color: tokens.textSecondary }}>
                  Less
                </Text>
                <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
                  <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: tokens.surfaceMuted, borderWidth: 1, borderColor: tokens.borderSubtle }} />
                  <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: tokens.accentContainer }} />
                  <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: tokens.accent + "66" }} />
                  <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: tokens.accent + "B3" }} />
                  <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: tokens.accent }} />
                </View>
                <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 11, color: tokens.textSecondary }}>
                  More
                </Text>
              </View>
            </View>

            {/* Selected-Day Header & Metric */}
            <View style={{ marginBottom: 14 }}>
              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 16,
                  color: tokens.textPrimary,
                }}
              >
                {selectedCalendarDateLabel}
              </Text>
              <Text
                style={{
                  fontFamily: "WorkSans-Bold",
                  fontSize: 28,
                  color: tokens.textPrimary,
                  letterSpacing: -0.5,
                  marginTop: 2,
                }}
              >
                {formatDuration(selectedCalendarDay?.totalUsageMs || 0)}
              </Text>
            </View>

            {/* Selected-Day App Usage */}
            <View style={{ marginBottom: 20 }}>
              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 15,
                  color: tokens.textPrimary,
                  marginBottom: 10,
                }}
              >
                App usage
              </Text>

              {isLoadingCalendarApps ? (
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 24,
                    alignItems: "center",
                  }}
                >
                  <ActivityIndicator size="small" color={tokens.accent} />
                </View>
              ) : qualifyingCalendarApps.length === 0 ? (
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                    borderRadius: 16,
                    padding: 20,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 13, color: tokens.textSecondary }}>
                    {(selectedCalendarDay?.totalUsageMs || 0) > 0
                      ? "No apps used for more than a minute."
                      : "No app usage recorded for this date"}
                  </Text>
                </View>
              ) : (
                <View
                  style={{
                    backgroundColor: tokens.surface,
                    borderColor: tokens.borderSubtle,
                    borderWidth: 1,
                    borderRadius: 16,
                    overflow: "hidden",
                  }}
                >
                  {visibleCalendarApps.map((app, index) => {
                    const isLast = index === visibleCalendarApps.length - 1;
                    const barWidthPct = Math.min(
                      100,
                      Math.max(4, Math.round((app.usedMs / maxCalendarAppMs) * 100))
                    );

                    return (
                      <View
                        key={`cal-app-${app.packageName}`}
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          paddingVertical: 12,
                          paddingHorizontal: 16,
                          borderBottomWidth: isLast ? 0 : 1,
                          borderBottomColor: tokens.borderSubtle,
                        }}
                      >
                        {/* Icon */}
                        {app.iconUri ? (
                          <Image
                            source={{ uri: app.iconUri }}
                            style={{ width: 36, height: 36, borderRadius: 8, marginRight: 12 }}
                            resizeMode="contain"
                          />
                        ) : app.iconBase64 ? (
                          <Image
                            source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                            style={{ width: 36, height: 36, borderRadius: 8, marginRight: 12 }}
                            resizeMode="contain"
                          />
                        ) : (
                          <View
                            style={{
                              width: 36,
                              height: 36,
                              borderRadius: 8,
                              backgroundColor: tokens.surfaceMuted,
                              alignItems: "center",
                              justifyContent: "center",
                              marginRight: 12,
                            }}
                          >
                            <Text style={{ fontFamily: "WorkSans-Bold", color: tokens.textPrimary, fontSize: 14 }}>
                              {app.appName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                        )}

                        {/* Name & Usage Bar */}
                        <View style={{ flex: 1, marginRight: 14 }}>
                          <Text
                            numberOfLines={1}
                            style={{
                              fontFamily: "WorkSans-SemiBold",
                              fontSize: 14.5,
                              color: tokens.textPrimary,
                            }}
                          >
                            {app.appName}
                          </Text>

                          <View
                            style={{
                              width: "100%",
                              height: 4,
                              backgroundColor: tokens.surfaceMuted,
                              borderRadius: 2,
                              marginTop: 6,
                              overflow: "hidden",
                            }}
                          >
                            <View
                              style={{
                                width: `${barWidthPct}%`,
                                height: "100%",
                                backgroundColor: tokens.accent,
                                borderRadius: 2,
                              }}
                            />
                          </View>
                        </View>

                        {/* Duration */}
                        <Text
                          style={{
                            fontFamily: "SpaceMono-Regular",
                            fontSize: 13,
                            color: tokens.textPrimary,
                          }}
                        >
                          {formatDuration(app.usedMs)}
                        </Text>
                      </View>
                    );
                  })}

                  {/* Show Remaining Apps Button */}
                  {qualifyingCalendarApps.length > 3 && (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        HapticsService.tick();
                        setIsCalendarAppsExpanded(!isCalendarAppsExpanded);
                      }}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "center",
                        paddingVertical: 14,
                        borderTopWidth: 1,
                        borderTopColor: tokens.borderSubtle,
                        gap: 6,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: "WorkSans-SemiBold",
                          fontSize: 13,
                          color: tokens.accent,
                        }}
                      >
                        {isCalendarAppsExpanded ? "Show fewer apps" : "Show remaining apps"}
                      </Text>
                      {isCalendarAppsExpanded ? (
                        <ChevronUp size={16} color={tokens.accent} />
                      ) : (
                        <ChevronDown size={16} color={tokens.accent} />
                      )}
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {/* LAST 30 DAYS: Bottom Export Action */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={handleOpenExport}
              accessibilityRole="button"
              accessibilityLabel="Export activity report"
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                paddingVertical: 14,
                borderRadius: 14,
                borderWidth: 1.5,
                borderColor: tokens.accent,
                gap: 8,
                marginTop: 6,
                marginBottom: 20,
              }}
            >
              <Download size={18} color={tokens.accent} strokeWidth={2} />
              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 15,
                  color: tokens.accent,
                }}
              >
                Export activity report
              </Text>
            </TouchableOpacity>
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
        onRequestClose={() => setShowExportSheet(false)}
      >
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" }}>
          <View
            style={{
              backgroundColor: tokens.surface,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: tokens.borderSubtle,
              paddingHorizontal: 20,
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 20) + 10,
              maxHeight: "90%",
            }}
          >
            {/* Drag Handle */}
            <View
              style={{
                width: 36,
                height: 4,
                backgroundColor: tokens.borderSubtle,
                borderRadius: 2,
                alignSelf: "center",
                marginBottom: 14,
              }}
            />

            {/* Header: Title + Close */}
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 4,
              }}
            >
              <Text
                style={{
                  fontFamily: "WorkSans-Bold",
                  fontSize: 20,
                  color: tokens.textPrimary,
                }}
              >
                Export report
              </Text>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setShowExportSheet(false)}
                accessibilityRole="button"
                accessibilityLabel="Close export sheet"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: tokens.surfaceMuted,
                }}
              >
                <X size={18} color={tokens.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text
              style={{
                fontFamily: "WorkSans-Regular",
                fontSize: 13,
                color: tokens.textSecondary,
                marginBottom: 16,
              }}
            >
              Choose a date range for your screen-time report.
            </Text>

            {exportError && (
              <View
                style={{
                  backgroundColor: tokens.dangerContainer,
                  padding: 10,
                  borderRadius: 10,
                  marginBottom: 12,
                }}
              >
                <Text
                  style={{
                    color: tokens.danger,
                    fontFamily: "WorkSans-Medium",
                    fontSize: 13,
                  }}
                >
                  {exportError}
                </Text>
              </View>
            )}

            {/* From & To Fields */}
            <View style={{ flexDirection: "row", gap: 10, marginBottom: 10 }}>
              {/* From Field */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setDatePickerTarget("from")}
                style={{
                  flex: 1,
                  backgroundColor: tokens.background,
                  borderWidth: 1,
                  borderColor: tokens.borderSubtle,
                  borderRadius: 12,
                  padding: 10,
                }}
              >
                <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 11, color: tokens.textSecondary, marginBottom: 4 }}>
                  From
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <CalendarIcon size={14} color={tokens.accent} />
                  <Text style={{ fontFamily: "WorkSans-SemiBold", fontSize: 13, color: tokens.textPrimary }}>
                    {exportFrom.getDate()} {MONTH_NAMES_SHORT[exportFrom.getMonth()]} {exportFrom.getFullYear()}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* To Field */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setDatePickerTarget("to")}
                style={{
                  flex: 1,
                  backgroundColor: tokens.background,
                  borderWidth: 1,
                  borderColor: tokens.borderSubtle,
                  borderRadius: 12,
                  padding: 10,
                }}
              >
                <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 11, color: tokens.textSecondary, marginBottom: 4 }}>
                  To
                </Text>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <CalendarIcon size={14} color={tokens.accent} />
                  <Text style={{ fontFamily: "WorkSans-SemiBold", fontSize: 13, color: tokens.textPrimary }}>
                    {exportTo.getDate()} {MONTH_NAMES_SHORT[exportTo.getMonth()]} {exportTo.getFullYear()}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Day Count */}
            <Text
              style={{
                fontFamily: "WorkSans-Regular",
                fontSize: 12,
                color: tokens.textSecondary,
                textAlign: "center",
                marginBottom: 14,
              }}
            >
              {exportDaysCount} day{exportDaysCount === 1 ? "" : "s"} selected
            </Text>

            {/* Quick Presets */}
            <View style={{ flexDirection: "row", gap: 8, marginBottom: 18 }}>
              {(["today", "7days", "30days"] as const).map((preset) => {
                const isSelected = exportPreset === preset;
                const label = preset === "today" ? "Today" : preset === "7days" ? "Last 7 days" : "Last 30 days";

                return (
                  <TouchableOpacity
                    key={`preset-${preset}`}
                    activeOpacity={0.7}
                    onPress={() => handleSelectPreset(preset)}
                    style={{
                      flex: 1,
                      paddingVertical: 9,
                      borderRadius: 20,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: isSelected ? tokens.accent : tokens.surfaceMuted,
                      borderWidth: 1,
                      borderColor: isSelected ? tokens.accent : tokens.borderSubtle,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: isSelected ? "WorkSans-SemiBold" : "WorkSans-Medium",
                        fontSize: 12.5,
                        color: isSelected ? tokens.onAccent : tokens.textPrimary,
                      }}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Report Includes Card */}
            <View
              style={{
                backgroundColor: tokens.background,
                borderWidth: 1,
                borderColor: tokens.borderSubtle,
                borderRadius: 14,
                padding: 14,
                marginBottom: 16,
              }}
            >
              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 13,
                  color: tokens.textPrimary,
                  marginBottom: 10,
                }}
              >
                Report includes
              </Text>

              {[
                "Screen-time summary",
                "Daily totals",
                "Complete app breakdown",
                "Activity charts",
              ].map((item, idx) => (
                <View key={`include-${idx}`} style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <View
                    style={{
                      width: 18,
                      height: 18,
                      borderRadius: 4,
                      backgroundColor: tokens.accent,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Check size={12} color={tokens.onAccent} strokeWidth={3} />
                  </View>
                  <Text style={{ fontFamily: "WorkSans-Regular", fontSize: 12.5, color: tokens.textPrimary }}>
                    {item}
                  </Text>
                </View>
              ))}

              <Text
                style={{
                  fontFamily: "WorkSans-Regular",
                  fontSize: 11,
                  color: tokens.textSecondary,
                  marginTop: 6,
                }}
              >
                Every selected day included.
              </Text>
            </View>

            {/* PDF Filename Preview */}
            <View style={{ marginBottom: 18 }}>
              <Text
                style={{
                  fontFamily: "WorkSans-SemiBold",
                  fontSize: 12.5,
                  color: tokens.textSecondary,
                  marginBottom: 6,
                }}
              >
                PDF filename
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: tokens.background,
                  borderWidth: 1,
                  borderColor: tokens.borderSubtle,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  gap: 8,
                }}
              >
                <FileText size={16} color={tokens.accent} />
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: "WorkSans-Medium",
                    fontSize: 13,
                    color: tokens.textPrimary,
                    flex: 1,
                  }}
                >
                  {exportFilename}
                </Text>
              </View>
            </View>

            {/* Primary Action Button: Generate PDF */}
            <TouchableOpacity
              activeOpacity={0.8}
              disabled={isGeneratingPdf}
              onPress={handleGeneratePdf}
              accessibilityRole="button"
              accessibilityLabel="Generate PDF"
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: tokens.accent,
                borderRadius: 14,
                paddingVertical: 15,
                gap: 8,
                opacity: isGeneratingPdf ? 0.7 : 1,
              }}
            >
              {isGeneratingPdf ? (
                <ActivityIndicator size="small" color={tokens.onAccent} />
              ) : (
                <>
                  <Download size={18} color={tokens.onAccent} strokeWidth={2.5} />
                  <Text
                    style={{
                      fontFamily: "WorkSans-Bold",
                      fontSize: 15,
                      color: tokens.onAccent,
                    }}
                  >
                    Generate PDF
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Date Picker Sub-Modal for From/To */}
        {datePickerTarget && (
          <RNModal
            transparent
            visible={true}
            animationType="fade"
            onRequestClose={() => setDatePickerTarget(null)}
          >
            <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", alignItems: "center", padding: 24 }}>
              <View
                style={{
                  width: "100%",
                  maxHeight: 400,
                  backgroundColor: tokens.surface,
                  borderRadius: 18,
                  borderWidth: 1,
                  borderColor: tokens.borderSubtle,
                  padding: 18,
                }}
              >
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                  <Text style={{ fontFamily: "WorkSans-Bold", fontSize: 16, color: tokens.textPrimary }}>
                    Select {datePickerTarget === "from" ? "Start" : "End"} Date
                  </Text>
                  <TouchableOpacity onPress={() => setDatePickerTarget(null)}>
                    <X size={18} color={tokens.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ maxHeight: 300 }}>
                  {Array.from({ length: 30 }).map((_, i) => {
                    const d = new Date();
                    d.setDate(d.getDate() - i);
                    d.setHours(datePickerTarget === "from" ? 0 : 23, datePickerTarget === "from" ? 0 : 59, 59, 999);

                    const label = `${WEEKDAY_NAMES_SHORT[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_SHORT[d.getMonth()]} ${d.getFullYear()}`;
                    const currentSelected = datePickerTarget === "from" ? exportFrom : exportTo;
                    const isSelectedDate = d.toDateString() === currentSelected.toDateString();

                    return (
                      <TouchableOpacity
                        key={`picker-date-${i}`}
                        activeOpacity={0.7}
                        onPress={() => {
                          HapticsService.tick();
                          if (datePickerTarget === "from") {
                            // Ensure From <= To
                            if (d.getTime() > exportTo.getTime()) {
                              setExportTo(new Date(d));
                            }
                            setExportFrom(new Date(d));
                          } else {
                            // Ensure To >= From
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
                          marginBottom: 4,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: isSelectedDate ? "WorkSans-Bold" : "WorkSans-Regular",
                            fontSize: 13.5,
                            color: isSelectedDate ? tokens.textPrimary : tokens.textSecondary,
                          }}
                        >
                          {i === 0 ? `Today (${label})` : label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            </View>
          </RNModal>
        )}
      </RNModal>
    </View>
  );
};

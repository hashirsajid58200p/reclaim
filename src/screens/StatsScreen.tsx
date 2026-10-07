import React, { useEffect, useState, useRef } from "react";
import { View, Text, ScrollView, TouchableOpacity, Image, ActivityIndicator, Modal as RNModal, Animated } from "react-native";
import { useApp } from "../context/AppContext";
import { NavigationHeader } from "../components/NavigationHeader";
import { BottomNavBar } from "../components/BottomNavBar";
import { Card } from "../components/ui/Card";
import { NativeBridge } from "../services/nativeBridge";
import { WeeklyStats } from "../types";
import { BarChart2, ChevronLeft, ChevronRight, Share2, Copy, FileText, CheckCircle2, X, Calendar, Award } from "lucide-react-native";
import { ExportService } from "../services/exportService";
import { calculateFocusStreak, getAchievedMilestone } from "../utils/streak";
import { HapticsService } from "../services/haptics";

interface DayAppUsage {
  packageName: string;
  appName: string;
  usedMs: number;
  iconBase64?: string;
  iconUri?: string;
}

const formatHoursVal = (ms: number) => {
  const hours = (ms / (1000 * 3600)).toFixed(1);
  return `${hours}h`;
};

interface ActivityBarProps {
  item: { day: string; totalUsageMs: number };
  idx: number;
  targetHeightPx: number;
  isSelected: boolean;
  dayOffsetForBar: number;
  barBg: string;
  barBorder: string;
  onSelect: (offset: number) => void;
}

const ActivityBar: React.FC<ActivityBarProps> = ({
  item,
  idx,
  targetHeightPx,
  isSelected,
  dayOffsetForBar,
  barBg,
  barBorder,
  onSelect,
}) => {
  const heightAnim = useRef(new Animated.Value(6)).current;
  const selectScaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    heightAnim.setValue(6);
    const delay = idx * 30;
    const timer = setTimeout(() => {
      Animated.timing(heightAnim, {
        toValue: targetHeightPx,
        duration: 260,
        useNativeDriver: false,
      }).start();
    }, delay);
    return () => clearTimeout(timer);
  }, [targetHeightPx, idx]);

  useEffect(() => {
    if (isSelected) {
      selectScaleAnim.setValue(0.92);
      Animated.spring(selectScaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 140,
        useNativeDriver: true,
      }).start();
    }
  }, [isSelected]);

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      onPress={() => onSelect(dayOffsetForBar)}
      className="flex-col items-center flex-1"
    >
      <View className="w-full h-36 justify-end items-center px-1">
        <Text
          numberOfLines={1}
          className={`font-mono-bold text-[10px] sm:text-[11px] text-center mb-1 ${
            isSelected ? "text-ink dark:text-bone" : "text-ink/80 dark:text-bone/80"
          }`}
        >
          {formatHoursVal(item.totalUsageMs)}
        </Text>

        <Animated.View
          style={{ height: heightAnim }}
          className={`w-full rounded-none border ${barBg} ${barBorder}`}
        />
      </View>

      <Animated.View
        style={{ transform: [{ scale: isSelected ? selectScaleAnim : 1 }] }}
        className="items-center mt-1.5"
      >
        <Text
          className={`text-xs ${
            isSelected ? "font-body-bold text-ink dark:text-bone" : "font-body text-ink-muted dark:text-bone-muted"
          }`}
        >
          {item.day}
        </Text>
        {isSelected ? (
          <View className="w-1.5 h-1.5 rounded-none bg-ink dark:bg-bone mt-0.5" />
        ) : (
          <View className="w-1.5 h-1.5 mt-0.5" />
        )}
      </Animated.View>
    </TouchableOpacity>
  );
};

export const StatsScreen: React.FC = () => {
  const {
    effectiveTheme,
    todayDeviceUsage,
    todayTotalUsageMs,
    weeklyUsageStats,
    trackedApps,
    refreshUsageStats,
  } = useApp();
  const isDark = effectiveTheme === "dark";
  const iconColor = isDark ? "#EDEAE2" : "#1B1A17";

  // dayOffset: 0 = Today, -1 = Yesterday, -2 = 2 days ago, ... up to -6
  const [selectedDayOffset, setSelectedDayOffset] = useState<number>(0);
  const [historicalDayApps, setHistoricalDayApps] = useState<DayAppUsage[]>([]);
  const [isLoadingHistorical, setIsLoadingHistorical] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"weekly" | "monthly">("weekly");
  const [monthlyStats, setMonthlyStats] = useState<Array<{ day: string; dateStr: string; totalUsageMs: number; dayOfMonth?: number }>>([]);
  const [selectedMonthlyIndex, setSelectedMonthlyIndex] = useState<number | null>(null);

  useEffect(() => {
    if (viewMode === "monthly") {
      NativeBridge.getMonthlyUsageStats().then((data) => {
        if (data && data.length > 0) {
          setMonthlyStats(data);
          setSelectedMonthlyIndex(data.length - 1);
        }
      });
    }
  }, [viewMode]);

  useEffect(() => {
    refreshUsageStats();
    const interval = setInterval(refreshUsageStats, 4000);
    return () => clearInterval(interval);
  }, [refreshUsageStats]);

  // Fetch specific historical day app breakdown if selectedDayOffset < 0 (ISSUE-07)
  useEffect(() => {
    if (selectedDayOffset === 0) {
      setIsLoadingHistorical(false);
      return;
    }

    let isMounted = true;
    setIsLoadingHistorical(true);
    setHistoricalDayApps([]); // Immediately clear previous day's apps so no stale flash!

    NativeBridge.getDayUsageStats(selectedDayOffset).then((data) => {
      if (isMounted) {
        if (data && data.length > 0) {
          const sorted = [...data].sort((a, b) => b.usedMs - a.usedMs);
          setHistoricalDayApps(sorted);
        } else {
          setHistoricalDayApps([]);
        }
        setIsLoadingHistorical(false);
      }
    }).catch(() => {
      if (isMounted) {
        setHistoricalDayApps([]);
        setIsLoadingHistorical(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [selectedDayOffset]);

  // If today (0), consume unified state from AppContext
  const dayApps: DayAppUsage[] = selectedDayOffset === 0
    ? todayDeviceUsage.map((d) => ({
        packageName: d.packageName,
        appName: d.appName,
        usedMs: d.usedMs,
        iconUri: d.iconUri,
        iconBase64: d.iconBase64,
      }))
    : historicalDayApps;

  // Compute 7 days stats
  const activeWeeklyStats: WeeklyStats[] = weeklyUsageStats.length === 7
    ? weeklyUsageStats.map((item, idx) => {
        // Ensure today's bar (index 6) matches today's exact total
        if (idx === 6 && todayTotalUsageMs > 0) {
          return { ...item, totalUsageMs: todayTotalUsageMs };
        }
        return item;
      })
    : (() => {
        const dayNames = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
        const fallback: WeeklyStats[] = [];
        for (let i = 6; i >= 0; i--) {
          const d = new Date();
          d.setDate(d.getDate() - i);
          fallback.push({
            day: dayNames[d.getDay()],
            dateStr: `${d.getMonth() + 1}/${d.getDate()}`,
            totalUsageMs: i === 0 ? todayTotalUsageMs : 0,
          });
        }
        return fallback;
      })();

  const totalWeeklyMs = activeWeeklyStats.reduce((acc, curr) => acc + curr.totalUsageMs, 0);
  const weeklyAverageMs = totalWeeklyMs / 7;
  const maxUsage = Math.max(1, ...activeWeeklyStats.map((w) => w.totalUsageMs));
  const streakDays = calculateFocusStreak(activeWeeklyStats, trackedApps);
  const milestone = getAchievedMilestone(streakDays);

  // Selected Day Label
  const getSelectedDayLabel = () => {
    if (selectedDayOffset === 0) return "TODAY";
    if (selectedDayOffset === -1) return "YESTERDAY";
    const d = new Date();
    d.setDate(d.getDate() + selectedDayOffset);
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
  };

  const selectedIndex = 6 + selectedDayOffset;
  const selectedDayTotalMs = selectedDayOffset === 0
    ? todayTotalUsageMs
    : dayApps.reduce((acc, curr) => acc + curr.usedMs, 0) || (activeWeeklyStats[selectedIndex]?.totalUsageMs ?? 0);

  const formatHours = (ms: number) => {
    const hours = (ms / (1000 * 3600)).toFixed(1);
    return `${hours}h`;
  };

  const formatMs = (ms: number) => {
    const totalMinutes = Math.round(ms / (1000 * 60));
    const hours = Math.floor(totalMinutes / 60);
    const minsRem = totalMinutes % 60;
    if (hours > 0) {
      return `${hours}h ${minsRem}m`;
    }
    return `${minsRem}m`;
  };

  const handleExport = () => {
    HapticsService.tick();
    setShowExportModal(true);
  };

  const handleCopyClipboard = async () => {
    setShowExportModal(false);
    const streakDays = calculateFocusStreak(activeWeeklyStats, trackedApps);
    const success = await ExportService.copyLedgerToClipboard({
      trackedApps,
      weeklyUsage: activeWeeklyStats,
      streakDays,
    });
    if (success) {
      HapticsService.success();
      setExportFeedback("Report copied to clipboard");
      setTimeout(() => setExportFeedback(null), 3500);
    }
  };

  const handleSharePdf = async () => {
    HapticsService.success();
    setShowExportModal(false);
    const streakDays = calculateFocusStreak(activeWeeklyStats, trackedApps);
    await ExportService.shareLedgerAsPdf(
      {
        trackedApps,
        weeklyUsage: activeWeeklyStats,
        streakDays,
      },
      effectiveTheme
    );
  };

  return (
    <View className="flex-1 bg-paper dark:bg-espresso">
      <NavigationHeader title="STATS" showBack />

      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 100 }}
        className="px-margin-page pt-4 flex-1"
      >
        {/* Title: Serif Display + Export Ledger Button */}
        <View className="flex-row items-center justify-between mb-3 gap-2">
          <Text numberOfLines={1} className="font-display text-2xl sm:text-3xl text-ink dark:text-bone tracking-tight flex-1 min-w-0">
            Screen Time
          </Text>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleExport}
            className="flex-row items-center gap-1.5 border border-ink dark:border-bone px-2.5 sm:px-3 py-1.5 bg-ink dark:bg-bone active:opacity-90 rounded-none shrink-0"
          >
            <Share2 size={13} color={isDark ? "#121110" : "#F6F4EF"} strokeWidth={1.5} />
            <Text className="font-mono-bold text-[9px] sm:text-[10px] uppercase text-paper dark:text-espresso tracking-[0.08em] sm:tracking-[0.1em]">
              EXPORT & SHARE
            </Text>
          </TouchableOpacity>
        </View>

        {/* Feedback Banner (e.g. after clipboard copy) */}
        {exportFeedback && (
          <View className="flex-row items-center gap-2 border border-amber dark:border-amber-dark bg-amber/10 p-2.5 mb-3">
            <CheckCircle2 size={14} color={isDark ? "#E0973F" : "#C1752F"} />
            <Text className="font-mono text-[10px] text-ink dark:text-bone uppercase tracking-wider flex-1">
              {exportFeedback}
            </Text>
          </View>
        )}

        {/* Streak Milestone Stamp Badge if achieved */}
        {milestone && (
          <View className="mb-4 p-3.5 border border-brass/60 dark:border-brass-dark/60 bg-brass/10 dark:bg-brass-dark/10 rounded-none flex-row items-center gap-3">
            <View className="w-9 h-9 border border-brass dark:border-brass-dark items-center justify-center shrink-0">
              <Award size={18} color={isDark ? "#E0973F" : "#C1752F"} strokeWidth={1.5} />
            </View>
            <View className="flex-1">
              <Text className="font-mono-bold text-[10px] text-brass dark:text-brass-dark uppercase tracking-[0.1em]">
                ★ {milestone.milestone}-DAY DISCIPLINE STAMP ACHIEVED
              </Text>
              <Text className="font-body text-xs text-ink dark:text-bone font-bold mt-0.5">
                {milestone.label}
              </Text>
              <Text className="font-body text-[11px] text-ink-muted dark:text-bone-muted leading-tight mt-0.5">
                {milestone.subtext}
              </Text>
            </View>
          </View>
        )}

        {/* View Toggle Dial */}
        <View className="flex-row border border-hairline dark:border-hairline-dark rounded-none overflow-hidden mb-5">
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              HapticsService.tick();
              setViewMode("weekly");
            }}
            className={`flex-1 py-2.5 items-center justify-center ${
              viewMode === "weekly"
                ? "bg-ink dark:bg-bone"
                : "bg-paper-surface dark:bg-espresso-surface"
            }`}
          >
            <Text
              className={`font-mono text-[10px] uppercase tracking-[0.08em] ${
                viewMode === "weekly"
                  ? "text-paper dark:text-espresso font-mono-bold"
                  : "text-ink dark:text-bone"
              }`}
            >
              7-DAY LEDGER
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => {
              HapticsService.tick();
              setViewMode("monthly");
            }}
            className={`flex-1 py-2.5 items-center justify-center border-l border-hairline dark:border-hairline-dark ${
              viewMode === "monthly"
                ? "bg-ink dark:bg-bone"
                : "bg-paper-surface dark:bg-espresso-surface"
            }`}
          >
            <Text
              className={`font-mono text-[10px] uppercase tracking-[0.08em] ${
                viewMode === "monthly"
                  ? "text-paper dark:text-espresso font-mono-bold"
                  : "text-ink dark:text-bone"
              }`}
            >
              MONTHLY HEATMAP
            </Text>
          </TouchableOpacity>
        </View>

        {viewMode === "monthly" ? (
          <Card className="p-4 mb-5 border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface rounded-none">
            <View className="flex-row items-center justify-between mb-3 px-1">
              <View className="flex-row items-center gap-2">
                <Calendar size={14} color={iconColor} strokeWidth={1.25} />
                <Text className="font-body-bold text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em]">
                  28-Day Activity Heatmap
                </Text>
              </View>
              <Text className="font-mono text-[10px] text-ink-muted dark:text-bone-muted uppercase">
                EXPOSURE RAMP
              </Text>
            </View>

            {/* Day of week headers */}
            <View className="flex-row justify-between mb-2 px-1">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <View key={`dow-${i}`} className="flex-1 items-center">
                  <Text className="font-mono text-[9px] text-ink-muted dark:text-bone-muted uppercase">
                    {d}
                  </Text>
                </View>
              ))}
            </View>

            {/* 28-day grid */}
            <View className="flex-row flex-wrap justify-between gap-y-1.5">
              {monthlyStats.map((item, idx) => {
                const isSelected = selectedMonthlyIndex === idx;
                const hoursVal = item.totalUsageMs / (1000 * 3600);
                let heatClass = "border border-hairline dark:border-hairline-dark bg-transparent";
                if (item.totalUsageMs > 0) {
                  if (hoursVal < 1.0) {
                    heatClass = isDark ? "bg-[#332E27] border-[#544E45]" : "bg-[#DAD6CC] border-[#B7B3A8]";
                  } else if (hoursVal < 2.5) {
                    heatClass = isDark ? "bg-[#746D62] border-[#948D80]" : "bg-[#958F84] border-[#726C60]";
                  } else if (hoursVal < 4.0) {
                    heatClass = isDark ? "bg-[#B2ACA1] border-[#CFCBC1]" : "bg-[#555148] border-[#38352F]";
                  } else {
                    heatClass = isDark ? "bg-brass-dark border-brass-dark" : "bg-brass border-brass";
                  }
                }

                return (
                  <TouchableOpacity
                    key={`month-${idx}`}
                    activeOpacity={0.7}
                    onPress={() => {
                      HapticsService.tick();
                      setSelectedMonthlyIndex(idx);
                    }}
                    style={{ width: "13%" }}
                    className={`aspect-square items-center justify-center rounded-none ${heatClass} ${
                      isSelected ? "border-2 border-ink dark:border-bone" : ""
                    }`}
                  >
                    <Text
                      className={`font-mono text-[10px] ${
                        isSelected
                          ? "font-mono-bold text-ink dark:text-bone"
                          : hoursVal >= 2.5
                          ? isDark ? "text-espresso font-mono-bold" : "text-paper font-mono-bold"
                          : "text-ink dark:text-bone"
                      }`}
                    >
                      {item.dayOfMonth || idx + 1}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Detail row */}
            {selectedMonthlyIndex !== null && monthlyStats[selectedMonthlyIndex] && (
              <View className="mt-4 pt-3 border-t border-hairline/60 dark:border-hairline-dark/60 flex-row items-center justify-between px-1">
                <View className="flex-col">
                  <Text className="font-mono text-[10px] text-ink-muted dark:text-bone-muted uppercase">
                    RECORD DATE
                  </Text>
                  <Text className="font-body-bold text-xs text-ink dark:text-bone mt-0.5">
                    {monthlyStats[selectedMonthlyIndex].dateStr} ({monthlyStats[selectedMonthlyIndex].day})
                  </Text>
                </View>
                <View className="flex-col items-end">
                  <Text className="font-mono text-[10px] text-ink-muted dark:text-bone-muted uppercase">
                    TOTAL SCREEN TIME
                  </Text>
                  <Text className="font-mono-bold text-sm text-ink dark:text-bone mt-0.5">
                    {formatHoursVal(monthlyStats[selectedMonthlyIndex].totalUsageMs)}
                  </Text>
                </View>
              </View>
            )}
          </Card>
        ) : (
          <>
            {/* Date Selector Carousel */}
        <View className="flex-row items-center justify-between border border-hairline dark:border-hairline-dark p-2 bg-paper-surface dark:bg-espresso-surface rounded-none mb-5 gap-2">
          <TouchableOpacity
            activeOpacity={0.7}
            disabled={selectedDayOffset <= -6}
            onPress={() => {
              HapticsService.tick();
              setSelectedDayOffset((prev) => Math.max(-6, prev - 1));
            }}
            className={`w-7 h-7 sm:w-8 sm:h-8 border border-hairline dark:border-hairline-dark items-center justify-center shrink-0 ${
              selectedDayOffset <= -6 ? "opacity-30" : "active:bg-ink/5 dark:active:bg-bone/5"
            }`}
          >
            <ChevronLeft size={16} color={iconColor} strokeWidth={1.25} />
          </TouchableOpacity>

          <View className="flex-col items-center flex-1 min-w-0 px-1">
            <Text numberOfLines={1} className="font-mono-bold text-[11px] sm:text-xs text-ink dark:text-bone uppercase tracking-[0.08em] sm:tracking-[0.12em] text-center">
              {getSelectedDayLabel()}
            </Text>
            <Text numberOfLines={1} className="font-mono text-[9px] sm:text-[10px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.06em] sm:tracking-[0.08em] mt-0.5 text-center">
              {selectedDayOffset === 0 ? "TODAY" : "PAST RECORD"}
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.7}
            disabled={selectedDayOffset >= 0}
            onPress={() => {
              HapticsService.tick();
              setSelectedDayOffset((prev) => Math.min(0, prev + 1));
            }}
            className={`w-7 h-7 sm:w-8 sm:h-8 border border-hairline dark:border-hairline-dark items-center justify-center shrink-0 ${
              selectedDayOffset >= 0 ? "opacity-30" : "active:bg-ink/5 dark:active:bg-bone/5"
            }`}
          >
            <ChevronRight size={16} color={iconColor} strokeWidth={1.25} />
          </TouchableOpacity>
        </View>

        {/* Selected Day Summary Card */}
        <Card className="flex-row justify-around items-center py-4 px-3 mb-5 rounded-none border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface">
          <View className="flex-1 items-center justify-center px-1">
            <Text
              numberOfLines={1}
              className="font-body-bold text-[9px] sm:text-[10px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.08em] sm:tracking-[0.12em] text-center"
            >
              {getSelectedDayLabel()} TOTAL
            </Text>
            <Text className="font-mono-bold text-2xl text-ink dark:text-bone mt-1">
              {formatHours(selectedDayTotalMs)}
            </Text>
          </View>

          <View className="w-px self-stretch my-0.5 bg-hairline dark:bg-hairline-dark" />

          <View className="flex-1 items-center justify-center px-1">
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              className="font-body-bold text-[10px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em] text-center"
            >
              7-DAY AVERAGE
            </Text>
            <Text className="font-mono-bold text-2xl text-ink dark:text-bone mt-1">
              {formatHours(weeklyAverageMs)}
            </Text>
          </View>
        </Card>

        {/* 7-Day Flat Hairline Bar Chart */}
        <Card className="pt-3 pb-3 px-4 mb-5 rounded-none border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface flex-col">
          <View className="flex-row items-center justify-between py-2.5 mb-3 px-2 sm:px-2.5 border-b border-hairline dark:border-hairline-dark">
            <View className="flex-row items-center gap-2 flex-1 pr-2 min-w-0">
              <BarChart2 size={15} strokeWidth={1.5} color={iconColor} style={{ marginTop: -1 }} />
              <Text numberOfLines={1} className="font-body-bold text-xs text-ink dark:text-bone uppercase tracking-[0.12em] leading-tight">
                7-Day Activity
              </Text>
            </View>
            <Text className="font-mono text-[10px] sm:text-[11px] text-ink-muted dark:text-bone-muted uppercase shrink-0 pl-2">
              {formatHours(totalWeeklyMs)} TOTAL
            </Text>
          </View>

          <View className="flex-row justify-between items-end h-48 pt-2 px-1">
            {activeWeeklyStats.map((item, idx) => {
              const targetHeightPx = Math.min(105, Math.max(6, Math.round((item.totalUsageMs / maxUsage) * 105)));
              const isSelected = idx === selectedIndex;
              const dayOffsetForBar = idx - 6;
              const isOverAverage = item.totalUsageMs > weeklyAverageMs;
              const isToday = dayOffsetForBar === 0;
              const isHardLockedDay = isToday
                ? trackedApps.some((app) => app.isLocked)
                : (isOverAverage && trackedApps.some((app) => app.isLocked));

              // ONLY the tapped/selected bar gets highlighted amber!
              let barBg = "bg-chart-ink-4 dark:bg-chart-ink-4-dark";
              let barBorder = "border-chart-ink-4 dark:border-chart-ink-4-dark";

              if (isSelected) {
                barBg = "bg-amber dark:bg-amber-dark";
                barBorder = "border-amber dark:border-amber-dark";
              } else if (isHardLockedDay) {
                barBg = "bg-locked-red dark:bg-locked-red-dark";
                barBorder = "border-locked-red dark:border-locked-red-dark";
              }

              return (
                <ActivityBar
                  key={idx}
                  item={item}
                  idx={idx}
                  targetHeightPx={targetHeightPx}
                  isSelected={isSelected}
                  dayOffsetForBar={dayOffsetForBar}
                  barBg={barBg}
                  barBorder={barBorder}
                  onSelect={(offset) => {
                    HapticsService.tick();
                    setSelectedDayOffset(offset);
                  }}
                />
              );
            })}
          </View>
        </Card>

        {/* Sorted App Usage Breakdown */}
        <View className="flex-col gap-2.5">
          <Text className="font-body-bold text-[11px] text-ink-muted dark:text-bone-muted uppercase tracking-[0.12em] px-1">
            {getSelectedDayLabel()} APPLICATION BREAKDOWN
          </Text>

          {isLoadingHistorical ? (
            <Card className="py-8 items-center justify-center border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface rounded-none">
              <ActivityIndicator size="small" color={isDark ? "#EDEAE2" : "#1B1A17"} />
            </Card>
          ) : dayApps.length === 0 ? (
            <Card className="py-6 items-center border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface rounded-none">
              <Text className="font-body text-xs text-ink-muted dark:text-bone-muted uppercase">
                No app usage recorded for this date
              </Text>
            </Card>
          ) : (
            dayApps.map((app) => {
              return (
                <View
                  key={app.packageName}
                  className="flex-row justify-between items-center py-3 px-3.5 border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface rounded-none"
                >
                  <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                    {app.iconUri ? (
                      <Image
                        source={{ uri: app.iconUri }}
                        className="w-8 h-8 rounded-none"
                        resizeMode="contain"
                      />
                    ) : app.iconBase64 ? (
                      <Image
                        source={{ uri: `data:image/png;base64,${app.iconBase64}` }}
                        className="w-8 h-8 rounded-none"
                        resizeMode="contain"
                      />
                    ) : (
                      <View className="w-8 h-8 rounded-none border border-hairline dark:border-hairline-dark bg-paper dark:bg-espresso items-center justify-center">
                        <Text className="font-display text-xs text-ink dark:text-bone font-bold">
                          {app.appName.charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    <Text numberOfLines={1} className="font-body-bold text-sm text-ink dark:text-bone uppercase tracking-wide flex-1">
                      {app.appName}
                    </Text>
                  </View>

                  <Text className="font-mono text-xs text-ink-muted dark:text-bone-muted uppercase">
                    {formatMs(app.usedMs)}
                  </Text>
                </View>
              );
            })
          )}
          </View>
        </>
      )}
      </ScrollView>

      <BottomNavBar />

      {/* Export & Share Options Modal */}
      <RNModal
        transparent
        visible={showExportModal}
        animationType="fade"
        onRequestClose={() => setShowExportModal(false)}
      >
        <View className="flex-1 bg-black/60 justify-center items-center px-6">
          <View className="w-full max-w-sm bg-paper-surface dark:bg-espresso-surface border border-hairline dark:border-hairline-dark p-5 rounded-none">
            {/* Modal Header */}
            <View className="flex-row items-center justify-between pb-3 mb-4 border-b border-hairline dark:border-hairline-dark">
              <View className="flex-1">
                <Text className="font-mono text-[10px] text-amber dark:text-amber-dark uppercase tracking-widest mb-0.5">
                  EXPORT LEDGER
                </Text>
                <Text className="font-display text-xl text-ink dark:text-bone">
                  Export & Share
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setShowExportModal(false)}
                className="w-7 h-7 items-center justify-center border border-hairline dark:border-hairline-dark active:bg-ink/5 dark:active:bg-bone/5"
              >
                <X size={14} color={iconColor} />
              </TouchableOpacity>
            </View>

            <Text className="font-body text-xs text-ink-muted dark:text-bone-muted mb-4 leading-relaxed">
              Export your focus discipline records and screen time history. Select your preferred export format below:
            </Text>

            {/* Option 1: Copy to Clipboard */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleCopyClipboard}
              className="flex-row items-start gap-3 border border-hairline dark:border-hairline-dark p-3.5 mb-2.5 bg-paper dark:bg-espresso active:bg-ink/5 dark:active:bg-bone/5 rounded-none"
            >
              <View className="w-8 h-8 items-center justify-center border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface shrink-0 mt-0.5">
                <Copy size={16} color={iconColor} strokeWidth={1.5} />
              </View>
              <View className="flex-1">
                <Text className="font-mono-bold text-xs uppercase text-ink dark:text-bone tracking-wide">
                  Copy to Clipboard
                </Text>
                <Text className="font-body text-[11px] text-ink-muted dark:text-bone-muted mt-0.5 leading-snug">
                  Monospace text ledger ready to paste into notes, documents, or journals.
                </Text>
              </View>
            </TouchableOpacity>

            {/* Option 2: Share as PDF */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleSharePdf}
              className="flex-row items-start gap-3 border border-hairline dark:border-hairline-dark p-3.5 mb-4 bg-paper dark:bg-espresso active:bg-ink/5 dark:active:bg-bone/5 rounded-none"
            >
              <View className="w-8 h-8 items-center justify-center border border-hairline dark:border-hairline-dark bg-paper-surface dark:bg-espresso-surface shrink-0 mt-0.5">
                <FileText size={16} color={isDark ? "#E0973F" : "#C1752F"} strokeWidth={1.5} />
              </View>
              <View className="flex-1">
                <Text className="font-mono-bold text-xs uppercase text-ink dark:text-bone tracking-wide">
                  Share as PDF
                </Text>
                <Text className="font-body text-[11px] text-ink-muted dark:text-bone-muted mt-0.5 leading-snug">
                  High-resolution document formatted to match your active {isDark ? "Darkroom" : "Light Table"} theme.
                </Text>
              </View>
            </TouchableOpacity>

            {/* Cancel */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setShowExportModal(false)}
              className="w-full py-2.5 border border-hairline dark:border-hairline-dark items-center justify-center active:bg-ink/5 dark:active:bg-bone/5"
            >
              <Text className="font-mono-bold text-xs uppercase text-ink-muted dark:text-bone-muted tracking-wider">
                CANCEL
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </RNModal>
    </View>
  );
};
